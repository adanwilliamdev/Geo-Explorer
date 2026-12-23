import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NotFoundError, PreconditionError, StorageError, ValidationError } from '../errors';
import { Logger, silentLogger } from '../logger';
import { MemoryStore, Store } from '../storage/store';
import { CertificateLevel, Clock, systemClock } from '../types';
import { parseCertificateLevel } from '../validation';
import { renderAscii, renderHtml, RenderableCertificate } from './certificateRender';
import { ProgressService } from './progressService';
import trailServiceDefault, { TrailService } from './trailService';

export type CertificateBasis = 'verified' | 'self-declared';
export type VerificationStatus = 'valid' | 'revoked' | 'tampered' | 'not_found';

export interface Certificate {
  id: string;
  userName: string;
  userId: string;
  tech: string;
  level: CertificateLevel;
  issuedAt: string;
  /** false após revogação ou se a assinatura não confere. */
  valid: boolean;
  /** "verified": o progresso registrado comprova a conclusão. "self-declared": não há comprovação. */
  basis: CertificateBasis;
  /** HMAC-SHA256 dos campos imutáveis; impede adulteração do arquivo de dados. */
  signature: string;
  /**
   * Versão do formato assinado. Ausente = v1 (legado): o nome do titular NÃO era coberto pela assinatura.
   * 2 = a assinatura também cobre `userName`.
   */
  sigVersion?: 2;
  revokedAt?: string;
  revokedReason?: string;
  /** HMAC da revogação (id, assinatura de emissão, data e motivo); impede "desrevogar" ou editar a revogação. */
  revocationSignature?: string;
}

export interface CertificateState {
  version: 1;
  certificates: Record<string, Certificate>;
}

export const emptyCertificateState = (): CertificateState => ({ version: 1, certificates: {} });

export interface IssueCertificateResult {
  certificate: Certificate;
  message: string;
  alreadyIssued: boolean;
  htmlContent: string;
  asciiArt: string;
  /** Caminho do HTML gravado em disco (quando há diretório de dados). */
  filePath?: string;
}

export interface VerificationResult {
  valid: boolean;
  status: VerificationStatus;
  message: string;
  certificate?: Certificate;
}

export interface RevokeCertificateResult {
  success: boolean;
  message: string;
}

export interface CertificateServiceDeps {
  store?: Store<CertificateState>;
  trails?: TrailService;
  /** Quando informado, habilita a verificação de conclusão pelo progresso do usuário. */
  progress?: ProgressService | null;
  secret?: string;
  /** Se true, recusa certificados sem conclusão comprovada. */
  strict?: boolean;
  clock?: Clock;
  timezone?: string;
  /** Pasta onde gravar o HTML de cada certificado emitido. */
  outputDir?: string | null;
  logger?: Logger;
}

const ID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: sem I, L, O, U
const ID_PATTERN = /^GEO-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/;

type Signable = Pick<Certificate, 'id' | 'userId' | 'tech' | 'level' | 'issuedAt' | 'basis' | 'userName' | 'sigVersion'>;

export class CertificateService {
  private readonly store: Store<CertificateState>;
  private readonly trails: TrailService;
  private readonly progress: ProgressService | null;
  private readonly secret: string;
  private readonly strict: boolean;
  private readonly clock: Clock;
  private readonly timezone: string;
  private readonly outputDir: string | null;
  private readonly logger: Logger;

  constructor(deps: CertificateServiceDeps = {}) {
    this.store = deps.store ?? new MemoryStore<CertificateState>(emptyCertificateState());
    this.trails = deps.trails ?? trailServiceDefault;
    this.progress = deps.progress ?? null;
    this.secret = deps.secret ?? randomBytes(32).toString('hex');
    this.strict = deps.strict ?? false;
    this.clock = deps.clock ?? systemClock;
    this.timezone = deps.timezone ?? 'America/Sao_Paulo';
    this.outputDir = deps.outputDir ?? null;
    this.logger = deps.logger ?? silentLogger;
  }

  /**
   * Emite um certificado de conclusão (idempotente: o mesmo usuário/trilha/nível não gera duplicatas).
   * @param level - nível concluído (padrão: 'completo', a trilha inteira)
   */
  issueCertificate(userName: string, tech: string, level: string = 'completo'): IssueCertificateResult {
    const name = userName.trim();
    if (name.length < 3) throw new ValidationError('Nome do usuário deve ter pelo menos 3 caracteres');

    const techKey = this.trails.resolveTech(tech);
    const trail = this.trails.getTrail(techKey);
    const parsedLevel = parseCertificateLevel(level);
    if (parsedLevel !== 'completo' && !trail.levels.includes(parsedLevel)) {
      throw new ValidationError(
        `A trilha "${techKey}" não possui o nível ${parsedLevel}. Níveis: ${trail.levels.join(', ')}`
      );
    }

    const userId = ProgressService.userIdFor(name);

    const findActive = (state: CertificateState): Certificate | undefined =>
      Object.values(state.certificates).find(
        (c) =>
          c.userId === userId &&
          c.tech === techKey &&
          c.level === parsedLevel &&
          // só reaproveita registros íntegros e não revogados: um registro adulterado nunca é devolvido
          // como "já emitido" (nem renderizado em HTML); nesse caso um certificado novo é emitido.
          this.signatureMatches(c) &&
          this.revocationState(c) === 'active'
      );

    // Caminho rápido (sem lock): evita regravar o arquivo em chamadas idempotentes.
    const quick = findActive(this.store.read());
    if (quick) return this.buildResult(quick, trail.title, true);

    // A checagem de duplicidade e a gravação acontecem na MESMA seção crítica: dois processos
    // emitindo o mesmo certificado ao mesmo tempo não conseguem gerar duplicatas.
    const { certificate, created } = this.store.update((state) => {
      const existing = findActive(state);
      if (existing) return { certificate: existing, created: false };

      const basis = this.resolveBasis(name, techKey, parsedLevel);
      const id = this.generateId(state);
      const unsigned: Omit<Certificate, 'valid' | 'signature'> = {
        id,
        userId,
        tech: techKey,
        level: parsedLevel,
        issuedAt: this.clock().toISOString(),
        basis,
        userName: name,
        sigVersion: 2,
      };
      const issued: Certificate = { ...unsigned, valid: true, signature: this.sign(unsigned) };
      state.certificates[id] = issued;
      return { certificate: issued, created: true };
    });

    return this.buildResult(certificate, trail.title, !created);
  }

  /** Verificação completa: informa também revogação e adulteração, sem lançar para "não encontrado". */
  verify(certificateId: string): VerificationResult {
    const id = certificateId.trim().toUpperCase();
    const certificate = this.store.read().certificates[id];
    if (!certificate) {
      return { valid: false, status: 'not_found', message: 'Certificado não encontrado' };
    }
    if (!this.signatureMatches(certificate)) {
      return {
        valid: false,
        status: 'tampered',
        message: 'A assinatura não confere: o registro foi alterado após a emissão',
        certificate: { ...certificate, valid: false },
      };
    }
    const revocation = this.revocationState(certificate);
    if (revocation === 'tampered') {
      return {
        valid: false,
        status: 'tampered',
        message: 'A assinatura da revogação não confere: o registro foi alterado após a revogação',
        certificate: { ...certificate, valid: false },
      };
    }
    if (revocation === 'revoked') {
      return {
        valid: false,
        status: 'revoked',
        message: `Certificado revogado${certificate.revokedReason ? `: ${certificate.revokedReason}` : ''}`,
        certificate: { ...certificate, valid: false },
      };
    }
    const legacy =
      certificate.sigVersion === undefined
        ? ' Atenção: emitido com assinatura antiga, que não cobre o nome do titular.'
        : '';
    return {
      valid: true,
      status: 'valid',
      message:
        (certificate.basis === 'verified'
          ? 'Certificado autêntico, com requisitos registrados na plataforma'
          : 'Certificado autêntico, porém autodeclarado (sem progresso que comprove a conclusão)') + legacy,
      certificate: { ...certificate },
    };
  }

  /** Retorna o certificado (com `valid` refletindo revogação/adulteração) ou lança se não existir. */
  verifyCertificate(certificateId: string): Certificate {
    const result = this.verify(certificateId);
    if (!result.certificate) throw new NotFoundError('Certificado não encontrado');
    return result.certificate;
  }

  revokeCertificate(certificateId: string, reason?: string): RevokeCertificateResult {
    const id = certificateId.trim().toUpperCase();
    return this.store.update((state) => {
      const certificate = state.certificates[id];
      if (!certificate) throw new NotFoundError('Certificado não encontrado');
      if (this.revocationState(certificate) !== 'active') {
        return { success: true, message: `Certificado ${id} já estava revogado` };
      }
      certificate.valid = false;
      certificate.revokedAt = this.clock().toISOString();
      if (reason) certificate.revokedReason = reason;
      certificate.revocationSignature = this.signRevocation(certificate);
      return { success: true, message: `Certificado ${id} revogado com sucesso` };
    });
  }

  listCertificates(filter: { userName?: string; tech?: string; includeRevoked?: boolean } = {}): Certificate[] {
    const userId = filter.userName ? ProgressService.userIdFor(filter.userName) : undefined;
    const tech = filter.tech ? this.trails.resolveTech(filter.tech) : undefined;
    return Object.values(this.store.read().certificates)
      .filter(
        (c) =>
          (!userId || c.userId === userId) &&
          (!tech || c.tech === tech) &&
          (filter.includeRevoked !== false || c.valid)
      )
      .map((c) => ({ ...c }));
  }

  /**
   * Apaga todos os certificados do usuário (direito de exclusão): os registros E os arquivos HTML
   * gravados em disco, que contêm o nome da pessoa. Retorna quantos certificados foram removidos.
   * Os arquivos são apagados antes dos registros: se algum não puder ser removido, a operação falha
   * sem tocar nos registros e pode ser repetida (nada fica órfão).
   */
  deleteByUser(userName: string): number {
    const userId = ProgressService.userIdFor(userName);
    return this.store.update((state) => {
      const ids = Object.keys(state.certificates).filter((id) => state.certificates[id].userId === userId);
      for (const id of ids) this.removeHtml(id);
      for (const id of ids) delete state.certificates[id];
      return ids.length;
    });
  }

  private removeHtml(id: string): void {
    if (!this.outputDir || !ID_PATTERN.test(id)) return; // o padrão também impede path traversal
    try {
      fs.rmSync(path.join(this.outputDir, `${id}.html`), { force: true });
    } catch (error) {
      throw new StorageError(`Não foi possível apagar o arquivo do certificado ${id}`, {
        cause: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // -------------------------------------------------------------------------

  private resolveBasis(userName: string, tech: string, level: CertificateLevel): CertificateBasis {
    if (this.progress) {
      const status = this.progress.getCompletionStatus(userName, tech, level);
      if (status.eligible) return 'verified';
      if (this.strict) {
        const parts: string[] = [];
        if (!status.userKnown) parts.push('nenhum progresso registrado para este usuário');
        if (status.missingModules.length > 0) {
          parts.push(`módulos pendentes: ${status.missingModules.map((m) => m.name).join(', ')}`);
        }
        if (status.missingChallengeLevels.length > 0) {
          parts.push(`desafio pendente nos níveis: ${status.missingChallengeLevels.join(', ')}`);
        }
        if (status.missingQuizLevels.length > 0) {
          parts.push(`quiz pendente nos níveis: ${status.missingQuizLevels.join(', ')}`);
        }
        throw new PreconditionError(`Requisitos do certificado não cumpridos (${parts.join('; ')})`, {
          missingModules: status.missingModules,
          missingChallengeLevels: status.missingChallengeLevels,
          missingQuizLevels: status.missingQuizLevels,
        });
      }
    } else if (this.strict) {
      throw new PreconditionError('Modo estrito exige o serviço de progresso configurado');
    }
    return 'self-declared';
  }

  private generateId(state: CertificateState): string {
    for (;;) {
      const bytes = randomBytes(12);
      const chars = Array.from(bytes as ArrayLike<number>, (b: number) => ID_ALPHABET[b % 32]);
      const id = `GEO-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
      if (!state.certificates[id]) return id;
    }
  }

  private canonical(c: Signable): string {
    if (c.sigVersion === 2) {
      // JSON evita ambiguidade de separador (um nome com "|" não consegue imitar outros campos).
      return JSON.stringify(['v2', c.id, c.userId, c.tech, c.level, c.issuedAt, c.basis, c.userName]);
    }
    return [c.id, c.userId, c.tech, c.level, c.issuedAt, c.basis].join('|'); // v1 (legado)
  }

  private sign(c: Signable): string {
    return createHmac('sha256', this.secret).update(this.canonical(c)).digest('hex');
  }

  private signatureMatches(c: Certificate): boolean {
    const expected = Buffer.from(this.sign(c), 'hex');
    const actual = Buffer.from(String(c.signature), 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private signRevocation(c: Certificate): string {
    const payload = ['revoked', c.id, c.signature, c.revokedAt ?? '', c.revokedReason ?? ''].join('|');
    return createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  /**
   * Situação de revogação lida do registro. Qualquer marca de revogação (`valid: false`, `revokedAt` ou
   * `revocationSignature`) exige assinatura coerente; assim, voltar `valid` para true não "desrevoga".
   * Registros antigos (revogados antes da assinatura existir) sem nenhum outro vestígio seguem como revogados.
   */
  private revocationState(c: Certificate): 'active' | 'revoked' | 'tampered' {
    const marked = !c.valid || c.revokedAt !== undefined || c.revocationSignature !== undefined;
    if (!marked) return 'active';
    if (c.revocationSignature === undefined) return c.valid ? 'tampered' : 'revoked';
    const expected = Buffer.from(this.signRevocation(c), 'hex');
    const actual = Buffer.from(String(c.revocationSignature), 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? 'revoked' : 'tampered';
  }

  private buildResult(certificate: Certificate, techTitle: string, alreadyIssued: boolean): IssueCertificateResult {
    const renderable: RenderableCertificate = {
      id: certificate.id,
      userName: certificate.userName,
      techTitle,
      level: certificate.level,
      issuedAt: certificate.issuedAt,
      basis: certificate.basis,
      fingerprint: certificate.signature.slice(0, 16),
      timezone: this.timezone,
    };
    const htmlContent = renderHtml(renderable);
    return {
      certificate: { ...certificate },
      message: alreadyIssued
        ? `Certificado já emitido anteriormente para ${certificate.userName}`
        : `Certificado emitido com sucesso para ${certificate.userName}!`,
      alreadyIssued,
      htmlContent,
      asciiArt: renderAscii(renderable),
      filePath: this.writeHtml(certificate.id, htmlContent),
    };
  }

  private writeHtml(id: string, html: string): string | undefined {
    if (!this.outputDir) return undefined;
    try {
      fs.mkdirSync(this.outputDir, { recursive: true });
      const file = path.join(this.outputDir, `${id}.html`);
      fs.writeFileSync(file, html, 'utf8');
      return file;
    } catch (error) {
      this.logger.warn('não foi possível gravar o HTML do certificado', {
        id,
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }
}

export default new CertificateService();
