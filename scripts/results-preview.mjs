import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2] ?? 3147);
const publication = process.argv[3] ?? 'provisional';
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use a port between 1024 and 65535.');
if (!['provisional', 'final'].includes(publication)) throw new Error('Use provisional or final for the fictional preview.');
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit', windowsHide: true,
  env: { ...process.env, NODE_ENV: 'development', MAHAVIRAA_RESULTS_PUBLICATION: 'off', MAHAVIRAA_RESULTS_DEMO: 'true',
    MAHAVIRAA_RESULTS_DEMO_PUBLICATION: publication,
    MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET: randomBytes(32).toString('hex'),
    MAHAVIRAA_RESULTS_DEMO_SIGNING_SECRET: randomBytes(32).toString('hex') },
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', code => { process.exitCode = code ?? 0; });
