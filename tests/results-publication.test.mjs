import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicationReader, publicationCacheMs } from '../lib/server/results-publication.mjs';
import { createResultsService } from '../lib/server/results-live.mjs';
import { resolveExamExperience } from '../lib/server/exam-experience.mjs';
import { resultsRuntime } from '../lib/server/results-runtime.mjs';
import { resultEnv, resultsScriptFixture, resultsPortalFixture, origin } from './fixtures/results.mjs';

test('signed status works while off, returns metadata only and never accesses spreadsheet configuration or rows', async () => {
  const upstream = resultsScriptFixture({ properties: {
    MAHAVIRAA_RESULTS_PUBLICATION: 'off', MAHAVIRAA_RESULTS_SPREADSHEET_ID: '',
  } });
  const env = { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final' };
  const service = createResultsService({ env, transport: upstream.transport });
  assert.equal(await service.publicationStatus(), 'off');
  assert.equal(upstream.reads.length, 0);
  const body = JSON.parse(upstream.calls[0].init.body);
  const signed = JSON.parse(body.payload);
  assert.equal(signed.operation, 'publicationStatus');
  assert.deepEqual(signed.input, {});
  assert.match(body.signature, /^[a-f0-9]{64}$/);
  const replay = upstream.post(upstream.calls[0].init.body);
  assert.equal(replay.error, 'REPLAYED');
  const tampered = upstream.post(JSON.stringify({ ...body, signature: '0'.repeat(64) }));
  assert.equal(tampered.error, 'UNAUTHORIZED');
});

test('cache coalesces checks, expires without stale fallback, isolates configuration and recovers after failure', async () => {
  let time = Date.now(), calls = 0, mode = 'final';
  const read = createPublicationReader({ now: () => time });
  const env = { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final' };
  const transport = async () => {
    calls++;
    if (mode === 'failure') throw Error('offline');
    return Response.json({ ok: true, dataset: 'synthetic', data: { publication: mode } });
  };
  const options = { env, transport };
  const results = await Promise.all(Array.from({ length: 15 }, () => read(options)));
  assert.equal(calls, 1);
  assert.ok(results.every(value => value.status === 'published'));
  mode = 'off';
  assert.equal((await read(options)).status, 'published'); // Explicit bounded cache window.
  time += publicationCacheMs;
  assert.deepEqual(await read(options), { status: 'closed', remoteClosed: true });
  mode = 'final'; time += publicationCacheMs;
  assert.equal((await read(options)).status, 'published');
  mode = 'failure'; time += publicationCacheMs;
  assert.deepEqual(await read(options), { status: 'unavailable' });
  mode = 'final'; time += 5000;
  assert.equal((await read(options)).status, 'published');
  mode = 'invalid';
  assert.equal((await read({ ...options, env: { ...env, MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET: 'a1'.repeat(32) } })).status, 'unavailable');
  const before = calls;
  assert.equal((await read({ ...options, env: { ...env, MAHAVIRAA_RESULTS_PUBLICATION: 'off' } })).status, 'closed');
  assert.equal((await read({ ...options, host: 'foreign.invalid' })).status, 'unavailable');
  assert.equal(calls, before);
});

test('malformed, oversized, wrong-dataset and HTTP failure statuses fail closed', async () => {
  const env = { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final' };
  for (const response of [
    Response.json({ ok: true, dataset: 'synthetic', data: { publication: 'final', student: 'unexpected' } }),
    Response.json({ ok: true, dataset: 'other', data: { publication: 'final' } }),
    Response.json({ ok: true, dataset: 'synthetic', data: { publication: true } }),
    new Response('not json'), new Response('offline', { status: 503 }),
    Response.json({ ok: true, dataset: 'synthetic', data: { publication: 'x'.repeat(70000) } }),
  ]) {
    const read = createPublicationReader();
    assert.equal((await read({ env, transport: async () => response })).status, 'unavailable');
  }
});

test('publication requests use a finite shared deadline and fail closed on abort', async () => {
  const env = { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final' };
  const read = createPublicationReader();
  let signal;
  const result = await read({ env, transport: async (_url, init) => {
    signal = init.signal;
    assert.ok(signal instanceof AbortSignal);
    throw new DOMException('Request timed out', 'TimeoutError');
  } });
  assert.ok(signal);
  assert.deepEqual(result, { status: 'unavailable' });
});

test('remote opening, withdrawal and failure control the page and all authorized API operations with website final fixed', async () => {
  const upstream = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: 'off' } });
  let time = upstream.clock;
  const publicationReader = createPublicationReader({ now: () => time });
  const fixture = resultsPortalFixture({ upstream, env: { MAHAVIRAA_RESULTS_PUBLICATION: 'final' }, publicationReader });
  const state = () => publicationReader({ env: fixture.env, transport: upstream.transport });
  assert.equal((await state()).status, 'closed');
  const view = resolveExamExperience({ now: time, results: await state() });
  assert.deepEqual(view.results, { status: 'coming-soon' });
  assert.equal((await fixture.challenge()).response.status, 403);
  for (const operation of ['search', 'result', 'artwork', 'reset']) {
    assert.equal((await fixture.call({ operation, ref: 'a'.repeat(32) })).data.code, 'UNPUBLISHED');
  }
  assert.equal(upstream.reads.length, 0);
  upstream.store.MAHAVIRAA_RESULTS_PUBLICATION = 'final'; time += publicationCacheMs;
  assert.equal((await state()).status, 'published');
  const found = await fixture.search({ seat: '000101' });
  const selected = await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie });
  assert.equal(selected.response.status, 200);
  assert.equal(selected.data.result.scholarship, '25%');
  const body = { operation: 'artwork', ref: found.data.matches[0].ref, revision: selected.data.artwork.revision };
  upstream.store.MAHAVIRAA_RESULTS_PUBLICATION = 'off';
  // Data requests retain their direct remote gate even while metadata is cached open.
  assert.equal((await fixture.call({ operation: 'result', ref: body.ref }, { cookie: selected.cookie })).data.code, 'UNPUBLISHED');
  time += publicationCacheMs;
  assert.equal((await fixture.call(body, { cookie: selected.cookie })).data.code, 'UNPUBLISHED');
  assert.equal((await fixture.challenge()).response.status, 403);
  assert.equal(fixture.env.MAHAVIRAA_RESULTS_PUBLICATION, 'final');
  const failed = resultsPortalFixture({ env: { MAHAVIRAA_RESULTS_PUBLICATION: 'final' },
    publicationReader: createPublicationReader(), transport: async () => { throw Error('offline'); } });
  assert.equal((await failed.challenge()).response.status, 503);
  for (const operation of ['search', 'result', 'artwork', 'reset']) {
    assert.equal((await failed.call({ operation, ref: 'a'.repeat(32) })).response.status, 503);
  }
});

test('runtime exposes remote closed status rather than the locally configured final status', async () => {
  const upstream = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: 'off' } });
  const env = { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final', MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET: 'b2'.repeat(32) };
  const runtime = await resultsRuntime(new Request(origin + '/results'), env, { transport: upstream.transport });
  assert.deepEqual(await runtime.status.json(), { open: false, publication: 'off' });
  assert.equal(runtime.availability.remoteClosed, true);
  assert.equal(upstream.reads.length, 0);
});
