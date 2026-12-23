import * as http from 'node:http';
import { AddressInfo } from 'node:net';
import { createHttpServer, route, toPublicVerification } from '../src/http/server';
import { makeServices, TestServices } from './helpers';

interface Res {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function request(server: http.Server, path: string, method = 'GET'): Promise<Res> {
  const { port } = server.address() as AddressInfo;
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

const listen = (server: http.Server): Promise<void> => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const close = (server: http.Server): Promise<void> => new Promise((resolve) => server.close(() => resolve()));

describe('servidor HTTP público', () => {
  let s: TestServices;
  let server: http.Server;
  let id: string;

  beforeEach(async () => {
    s = makeServices();
    id = s.certificates.issueCertificate('Ana <b>Costa</b>', 'java', 'iniciante').certificate.id;
    server = createHttpServer(s);
    await listen(server);
  });
  afterEach(() => close(server));

  test('health e página inicial com cabeçalhos de segurança', async () => {
    const health = await request(server, '/health');
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body).status).toBe('ok');

    const home = await request(server, '/');
    expect(home.status).toBe(200);
    expect(home.headers['content-type']).toContain('text/html');
    expect(home.headers['x-content-type-options']).toBe('nosniff');
    expect(home.headers['content-security-policy']).toContain("default-src 'none'");
    expect(home.headers['x-frame-options']).toBe('DENY');
    expect(home.body).toContain('GEO-XXXX-XXXX-XXXX');
  });

  test('verificação em HTML: válido, com todo texto dinâmico escapado', async () => {
    const res = await request(server, `/verify/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toContain('Certificado válido');
    expect(res.body).toContain('Ana &lt;b&gt;Costa&lt;/b&gt;');
    expect(res.body).not.toContain('<b>Costa');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('o código é aceito em minúsculas; o formulário redireciona para a URL canônica', async () => {
    expect((await request(server, `/verify/${id.toLowerCase()}`)).status).toBe(200);
    const redirect = await request(server, `/verify?code=${id.toLowerCase()}`);
    expect(redirect.status).toBe(303);
    expect(redirect.headers.location).toBe(`/verify/${id}`);
  });

  test('API JSON: válido, não encontrado e código inválido', async () => {
    const ok = await request(server, `/api/verify/${id}`);
    expect(ok.status).toBe(200);
    expect(ok.headers['access-control-allow-origin']).toBe('*');
    const body = JSON.parse(ok.body);
    expect(body).toMatchObject({ valid: true, status: 'valid' });
    expect(body.certificate).toMatchObject({ id, tech: 'java', level: 'iniciante', basis: 'self-declared' });
    expect(body.certificate.signature).toBeUndefined();

    const missing = await request(server, '/api/verify/GEO-AAAA-BBBB-CCCC');
    expect(missing.status).toBe(404);
    expect(JSON.parse(missing.body).status).toBe('not_found');
    expect((await request(server, '/api/verify/abc')).status).toBe(400);
    expect((await request(server, '/verify/abc')).status).toBe(400);
    expect((await request(server, '/verify?code=%3Cscript%3E')).body).not.toContain('<script>');
  });

  test('revogado mostra a situação sem vazar o motivo; adulterado não mostra dados', async () => {
    s.certificates.revokeCertificate(id, 'segredo interno do RH');
    const revoked = await request(server, `/api/verify/${id}`);
    expect(JSON.parse(revoked.body)).toMatchObject({ valid: false, status: 'revoked' });
    expect(revoked.body).not.toContain('segredo interno');
    expect((await request(server, `/verify/${id}`)).body).not.toContain('segredo interno');

    const tampered = toPublicVerification({
      valid: false,
      status: 'tampered',
      message: 'x',
      certificate: { ...s.certificates.verify(id).certificate!, userName: 'Fraudador' },
    });
    expect(tampered.certificate).toBeUndefined();
    expect(JSON.stringify(tampered)).not.toContain('Fraudador');
  });

  test('catálogo público, sem dados de usuários', async () => {
    const list = JSON.parse((await request(server, '/api/trails')).body);
    expect(list.length).toBe(9);
    expect(JSON.parse((await request(server, '/api/trails/go')).body).tech).toBe('go');
    expect((await request(server, '/api/trails/cobol')).status).toBe(404);
    expect((await request(server, '/api/progress')).status).toBe(404);
    expect((await request(server, '/api/leaderboard')).status).toBe(404);
  });

  test('somente leitura: métodos de escrita são recusados e HEAD não tem corpo', async () => {
    const post = await request(server, '/api/verify/' + id, 'POST');
    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, HEAD');
    expect((await request(server, '/health', 'DELETE')).status).toBe(405);
    const head = await request(server, '/health', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.body).toBe('');
  });

  test('URL muito longa e rota inexistente', async () => {
    expect((await request(server, `/x/${'a'.repeat(400)}`)).status).toBe(414);
    expect((await request(server, '/nada')).status).toBe(404);
    expect(route(s, 'GET', 'http://[invalid').status).toBe(400);
  });
});

describe('limite de requisições', () => {
  test('bloqueia com 429 após o limite e libera na janela seguinte', async () => {
    const s = makeServices();
    const clock = { t: 1_000 };
    const server = createHttpServer(s, { rateLimit: 3, rateWindowMs: 10_000, now: () => clock.t });
    await listen(server);
    try {
      for (let i = 0; i < 3; i++) expect((await request(server, '/health')).status).toBe(200);
      const blocked = await request(server, '/health');
      expect(blocked.status).toBe(429);
      expect(blocked.headers['retry-after']).toBe('10');
      clock.t += 10_001;
      expect((await request(server, '/health')).status).toBe(200);
    } finally {
      await close(server);
    }
  });
});

describe('rate limit atrás de proxy', () => {
  test.each([
    [false, 429],
    [true, 200],
  ])('trustProxy=%s: segundo IP recebe %i', async (trustProxy, expected) => {
    const server = createHttpServer(makeServices(), { rateLimit: 1, trustProxy });
    await listen(server);
    const { port } = server.address() as AddressInfo;
    const hit = (ip: string): Promise<number> =>
      new Promise((resolve, reject) => {
        http
          .get({ host: '127.0.0.1', port, path: '/health', headers: { 'x-forwarded-for': ip } }, (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          })
          .on('error', reject);
      });
    await hit('1.1.1.1');
    expect(await hit('2.2.2.2')).toBe(expected);
    await close(server);
  });
});
