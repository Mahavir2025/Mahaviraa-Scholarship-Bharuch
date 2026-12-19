import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resultsConfig } from '../lib/server/results-config.mjs';

const port = Number(process.argv[2] ?? 3148);
const publication = process.argv[3] ?? 'final';
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !['provisional', 'final'].includes(publication)) {
  throw new Error('Usage: node --env-file=.env.local scripts/results-local.mjs 3148 provisional|final');
}
if (process.env.VERCEL || process.env.MAHAVIRAA_RESULTS_PUBLICATION !== 'off' ||
    process.env.MAHAVIRAA_RESULTS_DATASET !== 'mahaviraa') throw new Error('Local testing requires real dataset and website publication off.');
const env = { ...process.env, NODE_ENV: 'development', MAHAVIRAA_RESULTS_PUBLICATION: 'off',
  MAHAVIRAA_RESULTS_DEMO: 'false', MAHAVIRAA_RESULTS_LOCAL: 'true', MAHAVIRAA_RESULTS_LOCAL_PUBLICATION: publication,
  MAHAVIRAA_RESULTS_ORIGIN: `http://127.0.0.1:${port}` };
resultsConfig(env);
console.log(`Local real-data Results: http://127.0.0.1:${port}/ (remote gate must match ${publication})`);
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: fileURLToPath(new URL('../', import.meta.url)), env, stdio: 'inherit', windowsHide: true,
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', code => { process.exitCode = code ?? 0; });
