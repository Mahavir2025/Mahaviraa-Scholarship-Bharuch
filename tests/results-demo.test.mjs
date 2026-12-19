import test from 'node:test';
import assert from 'node:assert/strict';
import { resultsDemoOptions } from '../lib/server/results-demo.mjs';
import { resultsRuntime } from '../lib/server/results-runtime.mjs';

const env = { NODE_ENV: 'development', MAHAVIRAA_RESULTS_DEMO: 'true', MAHAVIRAA_RESULTS_PUBLICATION: 'off',
  MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET: 'a7'.repeat(32), MAHAVIRAA_RESULTS_DEMO_SIGNING_SECRET: 'b8'.repeat(32) };
const origin = 'http://127.0.0.1:3147';
const request = (path = '/api/results', init) => new Request(origin + path, init);
async function call(body, cookie, settings = env) {
  const req = request('/api/results', { method: 'POST', headers: { 'content-type': 'application/json', origin,
    ...(cookie && { cookie }) }, body: JSON.stringify(body) });
  const response = await (await resultsRuntime(req, settings)).portal.handle(req);
  return { response, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function search(criteria, settings = env) {
  const req = request('/api/results/challenge'); let answer;
  const response = await (await resultsRuntime(req, settings)).portal.challenge(req, value => { answer = value; return new Response('fictional-image'); });
  return call({ operation: 'search', ...criteria, captcha: { token: response.headers.get('x-results-challenge'), answer } }, undefined, settings);
}

test('fictional workflow requires development, loopback, explicit opt-in and independent temporary keys', async () => {
  for (const override of [{ NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { VERCEL: '1' },
    { MAHAVIRAA_RESULTS_DEMO: 'false' }, { MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET: '' },
    { MAHAVIRAA_RESULTS_DEMO_SIGNING_SECRET: env.MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET },
    { MAHAVIRAA_RESULTS_SESSION_SECRET: env.MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET }]) {
    const runtime = await resultsRuntime(request(), { ...env, ...override });
    assert.equal(runtime.demo, false);
    assert.deepEqual(await runtime.status.json(), { open: false, publication: 'off' });
  }
  for (const req of [new Request('https://public.example.invalid/api/results'),
    request('/api/results', { headers: { host: 'public.example.invalid' } }),
    request('/api/results', { headers: { 'x-forwarded-for': '203.0.113.1' } }),
    request('/api/results', { headers: { 'x-forwarded-host': 'public.example.invalid' } }),
    request('/api/results', { headers: { forwarded: 'host=public.example.invalid' } })]) {
    assert.equal(resultsDemoOptions(req, env), null);
    assert.equal((await resultsRuntime(req, env)).demo, false);
  }
  assert.equal((await resultsRuntime(request('/api/results', { headers: { 'x-forwarded-for': '127.0.0.1' } }), env)).demo, true);
  const normalized = new Request('http://localhost:3147/api/results', { headers: { host: '127.0.0.1:3147' } });
  assert.equal(resultsDemoOptions(normalized, env).env.MAHAVIRAA_RESULTS_ORIGIN, origin);
  assert.equal(env.MAHAVIRAA_RESULTS_PUBLICATION, 'off');
});
test('separate runtime instances share fixture keys but keep real CAPTCHA and selected-result authorization', async () => {
  assert.deepEqual(await (await resultsRuntime(request(), env)).status.json(), { open: true, publication: 'provisional' });
  assert.equal((await call({ operation: 'search', name: 'Mira' })).data.code, 'CAPTCHA_FAILED');
  assert.equal((await call({ operation: 'result', ref: 'a'.repeat(32) })).data.code, 'VERIFICATION_REQUIRED');
  const found = await search({ seat: '000101' });
  assert.equal(found.data.matches.length, 1); assert.equal(found.data.matches[0].seat, '000101');
  assert.equal(found.data.matches[0].marks, undefined);
  assert.ok(found.cookie.startsWith('__Host-mahaviraa-results-public='));
  assert.equal((await call({ operation: 'result', ref: 'a'.repeat(32) }, found.cookie)).data.code, 'ACCESS_DENIED');
  const selected = await call({ operation: 'result', ref: found.data.matches[0].ref }, found.cookie);
  assert.equal(selected.data.result.marks, 86); assert.equal(selected.data.result.status, 'declared');
});
test('fictional fixtures cover partial names, caps, exact seats and all result states', async () => {
  const broad = await search({ name: 'Pat Raj' });
  assert.equal(broad.data.matches.length, 10); assert.equal(broad.data.truncated, true);
  assert.equal((await search({ seat: '101' })).data.matches.length, 0);
  for (const [seat, status] of [['000102', 'absent'], ['000103', 'pending'], ['000104', 'office-review'], ['000105', 'declared']]) {
    const found = await search({ seat });
    const selected = await call({ operation: 'result', ref: found.data.matches[0].ref }, found.cookie);
    assert.equal(selected.data.result.status, status);
    if (status !== 'declared') assert.equal(selected.data.result.marks, undefined);
    else assert.equal(selected.data.result.marks, 0);
  }
});

test('final fictional results use the shared template with final publication metadata', async () => {
  const settings = { ...env, MAHAVIRAA_RESULTS_DEMO_PUBLICATION: 'final' };
  const found = await search({ seat: '000101' }, settings);
  const selected = await call({ operation: 'result', ref: found.data.matches[0].ref }, found.cookie, settings);
  assert.equal(selected.data.result.publication, 'final');
  assert.equal(selected.data.result.scholarship, '30%'); assert.equal(selected.data.result.rank, 3);
  assert.equal(selected.data.sample, true);
  assert.equal(selected.data.artwork.status, 'available');
  assert.equal(selected.data.artwork.publication, 'final');
});
