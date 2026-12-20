import { CliIo, runCli } from '../src/index';
import { VERSION } from '../src/version';
import { makeServices } from './helpers';

function makeIo() {
  const services = makeServices();
  const out: string[] = [];
  const err: string[] = [];
  let started = 0;
  const http: Array<{ port: number; host: string }> = [];
  const io: CliIo = {
    stdout: (t) => { out.push(t); },
    stderr: (t) => { err.push(t); },
    createServices: () => services,
    startServer: async () => { started += 1; },
    startHttp: async (_s, port, host) => { http.push({ port, host }); },
  };
  return { io, out, err, services, started: () => started, http };
}

describe('CLI', () => {
  test('--version e --help', async () => {
    const a = makeIo();
    expect(await runCli(['--version'], a.io)).toBe(0);
    expect(a.out.join('')).toBe(`${VERSION}\n`);
    const b = makeIo();
    expect(await runCli(['--help'], b.io)).toBe(0);
    expect(b.out.join('')).toContain('GEO_DATA_DIR');
  });

  test('sem argumentos inicia o servidor e não escreve nada no stdout', async () => {
    const a = makeIo();
    expect(await runCli([], a.io)).toBe(null);
    expect(a.started()).toBe(1);
    expect(a.out.length).toBe(0);
  });

  test('http usa a configuração por padrão e aceita --port/--host', async () => {
    const a = makeIo();
    expect(await runCli(['http'], a.io)).toBe(null);
    expect(a.http).toEqual([{ port: 8080, host: '127.0.0.1' }]);
    const b = makeIo();
    expect(await runCli(['http', '--port', '9000', '--host=0.0.0.0'], b.io)).toBe(null);
    expect(b.http).toEqual([{ port: 9000, host: '0.0.0.0' }]);
    expect(a.out.length + b.out.length).toBe(0);
  });

  test('http rejeita porta inválida ou flag sem valor', async () => {
    for (const args of [['http', '--port', 'abc'], ['http', '--port', '70000'], ['http', '--port'], ['http', '--host']]) {
      const a = makeIo();
      expect(await runCli(args, a.io)).toBe(2);
      expect(a.http.length).toBe(0);
    }
  });

  test('verify retorna 0 para certificado válido e 1 para inexistente', async () => {
    const a = makeIo();
    const id = a.services.certificates.issueCertificate('Ana Costa', 'java').certificate.id;
    expect(await runCli(['verify', id], a.io)).toBe(0);
    expect(JSON.parse(a.out.join('')).status).toBe('valid');

    const b = makeIo();
    expect(await runCli(['verify', 'GEO-NADA'], b.io)).toBe(1);
  });

  test('argumentos inválidos retornam código 2', async () => {
    const a = makeIo();
    expect(await runCli(['verify'], a.io)).toBe(2);
    expect(await runCli(['xpto'], a.io)).toBe(2);
    expect(a.err.join('')).toContain('Comando desconhecido');
  });
});
