import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { previews } from './exam-lifecycle.mjs';

const name = process.argv[2];
const port = Number(process.argv[3] ?? '3140');
if (!Object.hasOwn(previews, name) || !Number.isInteger(port) || port < 1024 || port > 65_535) {
  console.error(`Usage: node tests/fixtures/serve-exam-lifecycle.mjs <${Object.keys(previews).join('|')}> [port]`);
  process.exit(1);
}

const fixture = previews[name];
const root = fileURLToPath(new URL('../../', import.meta.url));
const clock = new URL('./exam-preview-clock.mjs', import.meta.url).href;

const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: root,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    NODE_OPTIONS: `--import=${clock}`,
    MAHAVIRAA_HALL_TICKET_MODE: 'off',
    MAHAVIRAA_DEMO: 'false',
    MAHAVIRAA_EXAM_LIFECYCLE_CONFIG: fixture.schedule ? JSON.stringify(fixture.schedule) : '',
    MAHAVIRAA_ANSWER_KEYS_CONFIG: fixture.answers ? JSON.stringify(fixture.answers) : '',
    MAHAVIRAA_FIXTURE_EPOCH: String(Date.parse(fixture.at)),
    MAHAVIRAA_FIXTURE_ADVANCE: String(!!fixture.advancing),
  },
  stdio: 'inherit',
  windowsHide: true,
});

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill());
server.on('exit', code => { process.exitCode = code ?? 0; });
