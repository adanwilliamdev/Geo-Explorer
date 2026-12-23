import * as http from 'node:http';
import { Services } from '../container';
import { GeoError } from '../errors';
import { escapeHtml, formatDate, levelLabel } from '../services/certificateRender';
import { VerificationResult } from '../services/certificateService';
import { SERVER_NAME, VERSION } from '../version';

/**
 * Servidor HTTP **somente leitura** e público por desenho: verificação de certificados e catálogo de trilhas.
 * Nunca expõe progresso, ranking, usuários, assinaturas nem operações de escrita. Sem dependências externas.
 */

export interface HttpOptions {
  /** Requisições por IP por janela (padrão: 60). */
  rateLimit?: number;
  /** Janela do limite, em ms (padrão: 60 000). */
  rateWindowMs?: number;
  now?: () => number;
  /** Atrás de um proxy reverso confiável: usa o último IP do X-Forwarded-For. */
  trustProxy?: boolean;
}

const CODE_PATTERN = /^GEO-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/;
const MAX_URL_LENGTH = 300;
const MAX_TRACKED_IPS = 10_000;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-site',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

interface Reply {
  status: number;
  type: string;
  body: string;
  headers?: Record<string, string>;
}

const json = (status: number, value: unknown, extra: Record<string, string> = {}): Reply => ({
  status,
  type: 'application/json; charset=utf-8',
  body: `${JSON.stringify(value, null, 2)}\n`,
  headers: { 'Access-Control-Allow-Origin': '*', ...extra },
});

const html = (status: number, body: string): Reply => ({
  status,
  type: 'text/html; charset=utf-8',
  body,
  headers: { 'Cache-Control': 'no-store' },
});

// ---------------------------------------------------------------------------
// Visão pública de um certificado (nunca inclui assinatura nem o motivo da revogação)
// ---------------------------------------------------------------------------

interface PublicVerification {
  valid: boolean;
  status: VerificationResult['status'];
  message: string;
  certificate?: {
    id: string;
    holder: string;
    tech: string;
    level: string;
    issuedAt: string;
    basis: 'verified' | 'self-declared';
    revokedAt?: string;
  };
}

const STATUS_MESSAGE: Record<VerificationResult['status'], string> = {
  valid: 'Certificado autêntico.',
  revoked: 'Certificado revogado pela instituição emissora.',
  tampered: 'Não foi possível confirmar a autenticidade: o registro foi alterado após a emissão.',
  not_found: 'Nenhum certificado com este código foi encontrado.',
};

export function toPublicVerification(result: VerificationResult): PublicVerification {
  const base: PublicVerification = { valid: result.valid, status: result.status, message: STATUS_MESSAGE[result.status] };
  // Em registros adulterados nenhum dado é confiável: não são exibidos.
  if (!result.certificate || result.status === 'tampered' || result.status === 'not_found') return base;
  const c = result.certificate;
  return {
    ...base,
    certificate: {
      id: c.id,
      holder: c.userName,
      tech: c.tech,
      level: c.level,
      issuedAt: c.issuedAt,
      basis: c.basis,
      ...(c.revokedAt ? { revokedAt: c.revokedAt } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

const CSS = `
:root{color-scheme:light dark;--bg:#f5f7fb;--card:#fff;--fg:#14213d;--muted:#5c6b8a;--ok:#1b7f4b;--bad:#b3261e;--warn:#9a6700;--line:#dfe4ee}
@media (prefers-color-scheme:dark){:root{--bg:#0e1424;--card:#171f36;--fg:#e8ecf7;--muted:#9aa7c7;--ok:#4cc38a;--bad:#ff8a80;--warn:#f2c14e;--line:#2a3555}}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--fg);display:grid;place-items:center;min-height:100vh;padding:24px}
main{width:100%;max-width:560px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:32px}
h1{margin:0 0 4px;font-size:1.4rem}p.sub{margin:0 0 24px;color:var(--muted)}
form{display:flex;gap:8px;flex-wrap:wrap}input{flex:1;min-width:200px;padding:12px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;font:inherit;text-transform:uppercase;letter-spacing:.04em}
button{padding:12px 20px;border:0;border-radius:10px;background:var(--fg);color:var(--bg);font:inherit;font-weight:600;cursor:pointer}
.badge{display:inline-block;padding:4px 12px;border-radius:999px;font-weight:700;font-size:.9rem;margin-bottom:16px}
.valid{background:color-mix(in srgb,var(--ok) 15%,transparent);color:var(--ok)}.revoked,.tampered{background:color-mix(in srgb,var(--bad) 15%,transparent);color:var(--bad)}.not_found{background:color-mix(in srgb,var(--warn) 15%,transparent);color:var(--warn)}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:16px 0}dt{color:var(--muted)}dd{margin:0;font-weight:600;overflow-wrap:anywhere}
a{color:inherit}footer{margin-top:24px;font-size:.85rem;color:var(--muted)}code{font-family:ui-monospace,Menlo,monospace}`;

function page(title: string, content: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>${CSS}</style></head>
<body><main>${content}<footer>${escapeHtml(SERVER_NAME)} v${escapeHtml(VERSION)}</footer></main></body></html>`;
}

const searchForm = (value = ''): string => `<form method="get" action="/verify">
<input name="code" value="${escapeHtml(value)}" placeholder="GEO-XXXX-XXXX-XXXX" maxlength="32" autocomplete="off" spellcheck="false" aria-label="Código do certificado" required>
<button type="submit">Verificar</button></form>`;

function renderLanding(): string {
  return page(
    'Verificação de certificados',
    `<h1>🗺️ Verificação de certificados</h1><p class="sub">Informe o código impresso no certificado para confirmar se ele é autêntico.</p>${searchForm()}`
  );
}

const BADGE: Record<VerificationResult['status'], string> = {
  valid: '✔ Certificado válido',
  revoked: '✘ Certificado revogado',
  tampered: '⚠ Registro inconsistente',
  not_found: '? Não encontrado',
};

function renderVerification(code: string, v: PublicVerification, timezone: string): string {
  const c = v.certificate;
  const details = c
    ? `<dl><dt>Titular</dt><dd>${escapeHtml(c.holder)}</dd><dt>Trilha</dt><dd>${escapeHtml(c.tech)}</dd>` +
      `<dt>Nível</dt><dd>${escapeHtml(levelLabel(c.level as Parameters<typeof levelLabel>[0]))}</dd>` +
      `<dt>Emitido em</dt><dd>${escapeHtml(formatDate(c.issuedAt, timezone))}</dd>` +
      `<dt>Base</dt><dd>${c.basis === 'verified' ? 'Progresso registrado na plataforma' : 'Autodeclarado'}</dd>` +
      (c.revokedAt ? `<dt>Revogado em</dt><dd>${escapeHtml(formatDate(c.revokedAt, timezone))}</dd>` : '') +
      `<dt>Código</dt><dd><code>${escapeHtml(c.id)}</code></dd></dl>`
    : `<p>Código consultado: <code>${escapeHtml(code)}</code></p>`;
  return page(
    `Certificado ${code}`,
    `<span class="badge ${v.status}">${BADGE[v.status]}</span><h1>${escapeHtml(v.message)}</h1>${details}${searchForm()}`
  );
}

// ---------------------------------------------------------------------------
// Roteamento
// ---------------------------------------------------------------------------

function parseCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}

export function route(s: Services, method: string, rawUrl: string): Reply {
  if (method !== 'GET' && method !== 'HEAD') {
    return json(405, { error: 'Método não permitido' }, { Allow: 'GET, HEAD' });
  }
  if (rawUrl.length > MAX_URL_LENGTH) return json(414, { error: 'URL muito longa' });

  let url: URL;
  try {
    url = new URL(rawUrl, 'http://localhost');
  } catch {
    return json(400, { error: 'URL inválida' });
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/health') return json(200, { status: 'ok', name: SERVER_NAME, version: VERSION });
  if (path === '/') return html(200, renderLanding());

  if (path === '/verify') {
    const code = parseCode(url.searchParams.get('code') ?? '');
    if (!code) {
      return html(400, page('Código inválido', `<h1>Código inválido</h1><p class="sub">O código deve ter o formato <code>GEO-XXXX-XXXX-XXXX</code>.</p>${searchForm(url.searchParams.get('code')?.slice(0, 32) ?? '')}`));
    }
    return { status: 303, type: 'text/plain; charset=utf-8', body: '', headers: { Location: `/verify/${code}` } };
  }

  const verifyMatch = /^\/(api\/)?verify\/([^/]+)$/.exec(path);
  if (verifyMatch) {
    const isApi = Boolean(verifyMatch[1]);
    let decoded: string;
    try {
      decoded = decodeURIComponent(verifyMatch[2]);
    } catch {
      decoded = '';
    }
    const code = parseCode(decoded);
    if (!code) {
      return isApi
        ? json(400, { error: 'Código inválido: use o formato GEO-XXXX-XXXX-XXXX' }, { 'Cache-Control': 'no-store' })
        : html(400, page('Código inválido', `<h1>Código inválido</h1><p class="sub">O código deve ter o formato <code>GEO-XXXX-XXXX-XXXX</code>.</p>${searchForm()}`));
    }
    const result = toPublicVerification(s.certificates.verify(code));
    if (isApi) return json(result.status === 'not_found' ? 404 : 200, result, { 'Cache-Control': 'no-store' });
    return html(result.status === 'not_found' ? 404 : 200, renderVerification(code, result, s.config.timezone));
  }

  if (path === '/api/trails') return json(200, s.trails.listTrails(), { 'Cache-Control': 'public, max-age=300' });
  const trailMatch = /^\/api\/trails\/([a-z0-9-]+)$/.exec(path);
  if (trailMatch) {
    if (!s.trails.tryResolveTech(trailMatch[1])) return json(404, { error: 'Trilha não encontrada' });
    return json(200, s.trails.getTrail(trailMatch[1]), { 'Cache-Control': 'public, max-age=300' });
  }

  return json(404, { error: 'Rota não encontrada' });
}

// ---------------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------------

export function createHttpServer(s: Services, options: HttpOptions = {}): http.Server {
  const limit = options.rateLimit ?? 60;
  const windowMs = options.rateWindowMs ?? 60_000;
  const now = options.now ?? Date.now;
  const hits = new Map<string, { count: number; resetAt: number }>();

  const trustProxy = options.trustProxy ?? s.config.trustProxy;

  /** Limite por IP de origem. X-Forwarded-For só é lido com GEO_TRUST_PROXY=true. */
  const limited = (ip: string): boolean => {
    const t = now();
    if (hits.size > MAX_TRACKED_IPS) {
      for (const [key, entry] of hits) if (entry.resetAt <= t) hits.delete(key);
      if (hits.size > MAX_TRACKED_IPS) hits.clear();
    }
    const entry = hits.get(ip);
    if (!entry || entry.resetAt <= t) {
      hits.set(ip, { count: 1, resetAt: t + windowMs });
      return false;
    }
    entry.count += 1;
    return entry.count > limit;
  };

  return http.createServer((req, res) => {
    const send = (reply: Reply): void => {
      res.writeHead(reply.status, {
        ...SECURITY_HEADERS,
        'Content-Type': reply.type,
        'Content-Length': Buffer.byteLength(reply.body),
        ...reply.headers,
      });
      res.end(req.method === 'HEAD' ? undefined : reply.body);
    };

    try {
      const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() : '';
      if (limited(forwarded || req.socket.remoteAddress || 'desconhecido')) {
        send(json(429, { error: 'Muitas requisições. Tente novamente em instantes.' }, { 'Retry-After': String(Math.ceil(windowMs / 1000)) }));
        return;
      }
      send(route(s, req.method ?? 'GET', req.url ?? '/'));
    } catch (error) {
      if (!(error instanceof GeoError) || error.code === 'INTERNAL' || error.code === 'STORAGE') {
        s.logger.error('falha na requisição HTTP', {
          url: req.url?.slice(0, 100),
          error: error instanceof Error ? (error.stack ?? error.message) : String(error),
        });
      }
      send(json(500, { error: 'Erro interno inesperado' }));
    }
  });
}

/** Inicia o servidor e o encerra com segurança em SIGINT/SIGTERM. Resolve quando está escutando. */
export function startHttpServer(s: Services, port: number, host: string, options: HttpOptions = {}): Promise<http.Server> {
  const server = createHttpServer(s, options);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      const address = server.address();
      const shown = typeof address === 'object' && address ? address.port : port;
      s.logger.info(`${SERVER_NAME} v${VERSION} em execução (http)`, { host, port: shown });
      const shutdown = (signal: string): void => {
        s.logger.info(`${signal} recebido, encerrando`);
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 3000).unref();
      };
      process.once('SIGINT', () => shutdown('SIGINT'));
      process.once('SIGTERM', () => shutdown('SIGTERM'));
      resolve(server);
    });
  });
}
