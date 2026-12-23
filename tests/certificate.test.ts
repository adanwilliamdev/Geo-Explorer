import { createHmac } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CertificateService, CertificateState, emptyCertificateState } from '../src/services/certificateService';
import { MemoryStore } from '../src/storage/store';
import { completeUpTo, makeServices, passChallenges, SECRET, passQuizzes } from './helpers';

describe('CertificateService', () => {
  test('deve emitir certificado válido', () => {
    const { certificates } = makeServices();
    const result = certificates.issueCertificate('João Silva', 'java', 'completo');
    expect(result.certificate.userName).toBe('João Silva');
    expect(result.certificate.tech).toBe('java');
    expect(result.certificate.level).toBe('completo');
    expect(result.certificate.valid).toBe(true);
    expect(result.certificate.id).toMatch(/^GEO-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(result.message).toContain('emitido com sucesso');
    expect(result.alreadyIssued).toBe(false);
  });

  test('deve lançar erro para nome muito curto', () => {
    const { certificates } = makeServices();
    expect(() => certificates.issueCertificate('Jo', 'node')).toThrow('Nome do usuário deve ter pelo menos 3 caracteres');
  });

  test('não emite certificado para trilha ou nível inexistente', () => {
    const { certificates } = makeServices();
    expect(() => certificates.issueCertificate('Maria Santos', 'cobol')).toThrow('Trilha não encontrada');
    expect(() => certificates.issueCertificate('Maria Santos', 'java', 'mestre')).toThrow('Nível inválido');
  });

  test('é idempotente: mesmo usuário/trilha/nível não gera duplicata', () => {
    const { certificates } = makeServices();
    const a = certificates.issueCertificate('Maria Santos', 'react');
    const b = certificates.issueCertificate('maria santos', 'React');
    expect(b.alreadyIssued).toBe(true);
    expect(b.certificate.id).toBe(a.certificate.id);
    expect(certificates.listCertificates().length).toBe(1);
  });

  test('deve verificar certificado válido', () => {
    const { certificates } = makeServices();
    const issued = certificates.issueCertificate('Maria Santos', 'react');
    const cert = certificates.verifyCertificate(issued.certificate.id);
    expect(cert.valid).toBe(true);
    expect(certificates.verify(issued.certificate.id.toLowerCase()).status).toBe('valid');
  });

  test('verify informa não encontrado sem lançar; verifyCertificate lança', () => {
    const { certificates } = makeServices();
    expect(certificates.verify('INVALIDO-123').status).toBe('not_found');
    expect(() => certificates.verifyCertificate('INVALIDO-123')).toThrow('Certificado não encontrado');
  });

  test('certificado revogado deixa de ser válido (bug antigo: sempre retornava valid=true)', () => {
    const { certificates } = makeServices();
    const issued = certificates.issueCertificate('Pedro Lima', 'python');
    expect(certificates.revokeCertificate(issued.certificate.id, 'fraude').success).toBe(true);

    const result = certificates.verify(issued.certificate.id);
    expect(result.valid).toBe(false);
    expect(result.status).toBe('revoked');
    expect(result.message).toContain('fraude');
    expect(certificates.verifyCertificate(issued.certificate.id).valid).toBe(false);
    expect(certificates.revokeCertificate(issued.certificate.id).message).toContain('já estava revogado');
  });

  test('após revogação é possível emitir um novo certificado', () => {
    const { certificates } = makeServices();
    const first = certificates.issueCertificate('Pedro Lima', 'python');
    certificates.revokeCertificate(first.certificate.id);
    const second = certificates.issueCertificate('Pedro Lima', 'python');
    expect(second.alreadyIssued).toBe(false);
    expect(second.certificate.id === first.certificate.id).toBe(false);
  });

  test('detecta adulteração do registro (assinatura HMAC)', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana Costa', 'node').certificate.id;

    store.update((state) => {
      state.certificates[id].level = 'avancado';
    });
    const result = svc.verify(id);
    expect(result.status).toBe('tampered');
    expect(result.valid).toBe(false);
  });

  test('não é possível "desrevogar" um certificado editando o registro', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana Costa', 'node').certificate.id;
    svc.revokeCertificate(id, 'fraude');
    expect(svc.verify(id).status).toBe('revoked');

    store.update((state) => {
      state.certificates[id].valid = true;
    });
    expect(svc.verify(id).status).toBe('revoked'); // revokedAt/assinatura continuam no registro

    store.update((state) => {
      delete state.certificates[id].revocationSignature;
    });
    expect(svc.verify(id).status).toBe('tampered'); // valid=true + revokedAt sem assinatura
  });

  test('editar o motivo ou a data da revogação é detectado', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana Costa', 'node').certificate.id;
    svc.revokeCertificate(id, 'fraude');
    store.update((state) => {
      state.certificates[id].revokedReason = 'engano';
    });
    expect(svc.verify(id).status).toBe('tampered');
  });

  test('registro revogado antes da assinatura de revogação existir continua revogado', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana Costa', 'node').certificate.id;
    store.update((state) => {
      state.certificates[id].valid = false; // formato antigo: sem revokedAt nem revocationSignature
    });
    expect(svc.verify(id).status).toBe('revoked');
  });

  test('assinatura não confere com outro segredo', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const id = new CertificateService({ store, secret: SECRET }).issueCertificate('Ana Costa', 'node').certificate.id;
    expect(new CertificateService({ store, secret: 'outro-segredo-1234567' }).verify(id).status).toBe('tampered');
  });

  test('deve listar com filtros', () => {
    const { certificates } = makeServices();
    certificates.issueCertificate('Ana Costa', 'node');
    const b = certificates.issueCertificate('Bruno Alves', 'java');
    certificates.revokeCertificate(b.certificate.id);
    expect(certificates.listCertificates().length).toBe(2);
    expect(certificates.listCertificates({ userName: 'ana costa' }).length).toBe(1);
    expect(certificates.listCertificates({ tech: 'java', includeRevoked: false }).length).toBe(0);
  });

  test('HTML e ASCII são gerados e o HTML escapa o nome (anti-XSS)', () => {
    const { certificates } = makeServices();
    const result = certificates.issueCertificate('<script>alert(1)</script> Eve', 'node');
    expect(result.htmlContent).toContain('<html');
    expect(result.htmlContent).toContain('&lt;script&gt;');
    expect(result.htmlContent.includes('<script>')).toBe(false);
    expect(result.asciiArt).toContain('CERTIFICADO');
  });

  test('ASCII quebra nomes longos sem estourar a moldura', () => {
    const { certificates } = makeServices();
    const long = 'Maria da Conceição Aparecida de Albuquerque e Vasconcelos Figueiredo Neto';
    const lines = certificates.issueCertificate(long, 'node').asciiArt.split('\n').filter((l) => l.startsWith('|'));
    expect(lines.every((l) => l.length === 61)).toBe(true);
  });

  test('grava o HTML em disco quando há diretório de saída', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geo-cert-'));
    try {
      const svc = new CertificateService({ secret: SECRET, outputDir: dir });
      const result = svc.issueCertificate('Ana Costa', 'node');
      expect(result.filePath).toBe(path.join(dir, `${result.certificate.id}.html`));
      expect(fs.readFileSync(result.filePath as string, 'utf8')).toContain(result.certificate.id);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('sem progresso comprovado o certificado é autodeclarado', () => {
    const { certificates } = makeServices();
    expect(certificates.issueCertificate('Ana Costa', 'node').certificate.basis).toBe('self-declared');
  });

  test('com conclusão comprovada pelo progresso o certificado é verified', () => {
    const s = makeServices();
    completeUpTo(s, 'Ana Costa', 'typescript');
    passChallenges(s, 'Ana Costa', 'typescript', ['iniciante', 'intermediario', 'avancado']);
    passQuizzes(s, 'Ana Costa', 'typescript', ['iniciante', 'intermediario', 'avancado']);
    const issued = s.certificates.issueCertificate('Ana Costa', 'typescript');
    expect(issued.certificate.basis).toBe('verified');
    expect(s.certificates.verify(issued.certificate.id).message).toContain('requisitos registrados');
  });

  test('certificado por nível exige apenas os módulos e o desafio daquele nível', () => {
    const s = makeServices();
    completeUpTo(s, 'Ana Costa', 'java', 'iniciante');
    expect(s.certificates.issueCertificate('Ana Costa', 'java', 'iniciante').certificate.basis).toBe('self-declared');
    passChallenges(s, 'Ana Costa', 'java', ['iniciante']);
    passQuizzes(s, 'Ana Costa', 'java', ['iniciante']);
    expect(s.certificates.issueCertificate('Ana Costa', 'java', 'Iniciante').alreadyIssued).toBe(true);
    s.certificates.revokeCertificate(s.certificates.listCertificates()[0].id);
    expect(s.certificates.issueCertificate('Ana Costa', 'java', 'iniciante').certificate.basis).toBe('verified');
  });

  test('modo estrito recusa certificado sem conclusão e lista o que falta', () => {
    const s = makeServices({ strict: true });
    expect(() => s.certificates.issueCertificate('Ana Costa', 'devops')).toThrow('nenhum progresso registrado');
    s.progress.enroll('Ana Costa', 'devops');
    expect(() => s.certificates.issueCertificate('Ana Costa', 'devops')).toThrow('módulos pendentes');
  });

  test('modo estrito emite quando a conclusão é comprovada', () => {
    const s = makeServices({ strict: true });
    completeUpTo(s, 'Ana Costa', 'devops');
    passChallenges(s, 'Ana Costa', 'devops', ['iniciante', 'intermediario', 'avancado']);
    passQuizzes(s, 'Ana Costa', 'devops', ['iniciante', 'intermediario', 'avancado']);
    expect(s.certificates.issueCertificate('Ana Costa', 'devops').certificate.basis).toBe('verified');
  });

  test('deleteByUser remove apenas os certificados da pessoa', () => {
    const { certificates } = makeServices();
    certificates.issueCertificate('Ana Costa', 'node');
    certificates.issueCertificate('Ana Costa', 'java');
    certificates.issueCertificate('Bruno Alves', 'java');
    expect(certificates.deleteByUser('ana costa')).toBe(2);
    expect(certificates.listCertificates().length).toBe(1);
  });
});

describe('CertificateService: nome assinado, exclusão de arquivos e emissão atômica', () => {
  test('editar o nome do titular é detectado (assinatura v2 cobre userName)', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const issued = svc.issueCertificate('Ana Costa', 'node', 'iniciante').certificate;
    expect(issued.sigVersion).toBe(2);

    store.update((state) => {
      state.certificates[issued.id].userName = 'Maria Souza';
    });
    const result = svc.verify(issued.id);
    expect(result.status).toBe('tampered');
    expect(result.valid).toBe(false);
  });

  test('remover sigVersion para cair no formato legado não burla a assinatura', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana Costa', 'node', 'iniciante').certificate.id;
    store.update((state) => {
      delete state.certificates[id].sigVersion;
      state.certificates[id].userName = 'Maria Souza';
    });
    expect(svc.verify(id).status).toBe('tampered');
  });

  test('certificado legado (v1) continua válido, com aviso de que o nome não é coberto', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana Costa', 'node', 'iniciante').certificate.id;
    store.update((state) => {
      const c = state.certificates[id];
      delete c.sigVersion;
      c.signature = createHmac('sha256', SECRET)
        .update([c.id, c.userId, c.tech, c.level, c.issuedAt, c.basis].join('|'))
        .digest('hex');
    });
    const result = svc.verify(id);
    expect(result.status).toBe('valid');
    expect(result.message).toContain('assinatura antiga');
  });

  test('nome com "|" não consegue imitar outros campos assinados', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const id = svc.issueCertificate('Ana|Costa', 'node', 'iniciante').certificate.id;
    expect(svc.verify(id).status).toBe('valid');
    store.update((state) => {
      state.certificates[id].userName = 'Ana';
    });
    expect(svc.verify(id).status).toBe('tampered');
  });

  test('deleteByUser apaga também os arquivos HTML (e só os da pessoa)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geo-cert-'));
    try {
      const svc = new CertificateService({ secret: SECRET, outputDir: dir });
      const ana1 = svc.issueCertificate('Ana Costa', 'node', 'iniciante');
      const ana2 = svc.issueCertificate('Ana Costa', 'java', 'iniciante');
      const bruno = svc.issueCertificate('Bruno Alves', 'java', 'iniciante');
      for (const r of [ana1, ana2, bruno]) expect(fs.existsSync(r.filePath as string)).toBe(true);

      expect(svc.deleteByUser('ana costa')).toBe(2);
      expect(fs.existsSync(ana1.filePath as string)).toBe(false);
      expect(fs.existsSync(ana2.filePath as string)).toBe(false);
      expect(fs.existsSync(bruno.filePath as string)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('deleteByUser nunca apaga arquivos fora da pasta de certificados (id adulterado)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geo-cert-'));
    const outside = path.join(dir, 'fora.html');
    const certDir = path.join(dir, 'certificates');
    fs.mkdirSync(certDir);
    fs.writeFileSync(outside, 'não apague');
    try {
      const store = new MemoryStore<CertificateState>(emptyCertificateState());
      const svc = new CertificateService({ store, secret: SECRET, outputDir: certDir });
      store.update((state) => {
        state.certificates['../fora'] = {
          id: '../fora', userId: 'ana-costa', userName: 'Ana Costa', tech: 'node', level: 'iniciante',
          issuedAt: '2026-01-01T00:00:00.000Z', valid: true, basis: 'self-declared', signature: 'x',
        };
      });
      expect(svc.deleteByUser('Ana Costa')).toBe(1);
      expect(fs.existsSync(outside)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('emissão simultânea não duplica: a checagem de duplicidade roda dentro do lock', () => {
    const real = new MemoryStore<CertificateState>(emptyCertificateState());
    // Simula o outro processo: o 1º read() do segundo serviço ainda enxerga o estado antigo (vazio).
    let stale = true;
    const racing = {
      read: () => (stale ? ((stale = false), emptyCertificateState()) : real.read()),
      update: <R,>(mutator: (draft: CertificateState) => R): R => real.update(mutator),
    };
    const a = new CertificateService({ store: real, secret: SECRET }).issueCertificate('Ana Costa', 'react', 'iniciante');
    const b = new CertificateService({ store: racing, secret: SECRET }).issueCertificate('Ana Costa', 'react', 'iniciante');

    expect(b.alreadyIssued).toBe(true);
    expect(b.certificate.id).toBe(a.certificate.id);
    expect(Object.keys(real.read().certificates)).toHaveLength(1);
  });

  test('reemitir não devolve (nem renderiza) um registro adulterado como "já emitido"', () => {
    const store = new MemoryStore<CertificateState>(emptyCertificateState());
    const svc = new CertificateService({ store, secret: SECRET });
    const first = svc.issueCertificate('Ana Costa', 'node', 'iniciante').certificate;
    store.update((state) => {
      state.certificates[first.id].userName = 'Maria Souza';
    });

    const again = svc.issueCertificate('Ana Costa', 'node', 'iniciante');
    expect(again.alreadyIssued).toBe(false);
    expect(again.certificate.id).not.toBe(first.id);
    expect(again.certificate.userName).toBe('Ana Costa');
    expect(again.htmlContent).not.toContain('Maria Souza');
    expect(svc.verify(first.id).status).toBe('tampered');
    expect(svc.verify(again.certificate.id).status).toBe('valid');
  });

  test('modo estrito recusado dentro do lock não grava nada', () => {
    const s = makeServices({ strict: true });
    expect(() => s.certificates.issueCertificate('Ana Costa', 'node', 'iniciante')).toThrow(
      'Requisitos do certificado não cumpridos'
    );
    expect(s.certificates.listCertificates()).toHaveLength(0);
  });
});
