import test from 'node:test';
import assert from 'node:assert/strict';
import { localResultsOptions } from '../lib/server/results-local.mjs';
import { resultsRuntime } from '../lib/server/results-runtime.mjs';
import { readResultsArtwork } from '../lib/server/results-artwork.mjs';
import { resultEnv, resultsScriptFixture } from './fixtures/results.mjs';
import { resultFilename } from '../lib/results/png.mjs';

const origin = 'http://127.0.0.1:3148';
const env = { ...resultEnv, NODE_ENV: 'development', MAHAVIRAA_RESULTS_LOCAL: 'true',
  MAHAVIRAA_RESULTS_PUBLICATION: 'off', MAHAVIRAA_RESULTS_LOCAL_PUBLICATION: 'provisional',
  MAHAVIRAA_RESULTS_DATASET: 'mahaviraa', MAHAVIRAA_RESULTS_ORIGIN: origin, MAHAVIRAA_RESULTS_DEMO: 'false' };
const request = new Request(origin);

test('local real-data stage uses existing credentials and leaves website publication off', async () => {
  for (const stage of ['provisional', 'final']) {
    const input = { ...env, MAHAVIRAA_RESULTS_LOCAL_PUBLICATION: stage };
    const options = localResultsOptions(request, input);
    assert.equal(options.env.MAHAVIRAA_RESULTS_PUBLICATION, stage);
    assert.equal(options.env.MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET, input.MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET);
    assert.equal(input.MAHAVIRAA_RESULTS_PUBLICATION, 'off');
    const upstream = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_DATASET: 'mahaviraa', MAHAVIRAA_RESULTS_PUBLICATION: stage } });
    assert.deepEqual(await (await resultsRuntime(request, input, { transport: upstream.transport })).status.json(), { open: true, publication: stage });
  }
});
test('local override fails closed on production, hosted, foreign and forwarded requests', async () => {
  for (const changes of [{ NODE_ENV: 'production' }, { VERCEL: '1' }, { MAHAVIRAA_RESULTS_DEMO: 'true' },
    { MAHAVIRAA_RESULTS_DATASET: 'synthetic' }, { MAHAVIRAA_RESULTS_PUBLICATION: 'final' }]) {
    assert.equal(localResultsOptions(request, { ...env, ...changes }), null);
    assert.equal((await (await resultsRuntime(request, { ...env, ...changes })).status.json()).open, false);
  }
  for (const headers of [{ host: 'example.invalid' }, { 'x-forwarded-for': '192.0.2.1' }, { forwarded: 'for=127.0.0.1' }]) {
    assert.equal(localResultsOptions(new Request(origin, { headers }), env), null);
  }
});
test('temporary artwork is authorized for local non-official output only', async () => {
  const local = localResultsOptions(request, env);
  const art = await readResultsArtwork({ publication: 'provisional', sample: false, ...local });
  assert.equal(art.status, 'available');
  assert.equal(art.localPreview, true);
  assert.equal((await readResultsArtwork({ publication: 'provisional', sample: false, ...local, env: { ...local.env, NODE_ENV: 'production' } })).status, 'unapproved');
  assert.match(resultFilename({ publication: 'final', seat: '000101' }, false, true), /000101-NON-OFFICIAL\.png$/);
});
