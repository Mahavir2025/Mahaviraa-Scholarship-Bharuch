import test from 'node:test';
import assert from 'node:assert/strict';
import { resultsConfig, resultsPublication } from '../lib/server/results-config.mjs';
import { resultsStatus } from '../lib/server/results-portal.mjs';
import { createResultsService } from '../lib/server/results-live.mjs';
import { signedRequest } from '../lib/server/hall-ticket-live.mjs';
import { checkCaptcha, issueCaptcha, newGrant, publicHallTicketConfig, readGrant, sealGrant } from '../lib/server/hall-ticket-public-security.mjs';
import { fictionalRow, resultEnv, resultsPortalFixture, resultsScriptFixture, secret } from './fixtures/results.mjs';

test('publication defaults off and blocks every operation without configuration or upstream reads', async () => {
  assert.equal(resultsPublication({}), 'off');
  for (const publication of [undefined, 'off', 'PROVISIONAL', 'final@tomorrow', 'unknown']) {
    const fixture = resultsPortalFixture({ env: { MAHAVIRAA_RESULTS_PUBLICATION: publication, MAHAVIRAA_RESULTS_SESSION_SECRET: '' } });
    assert.deepEqual(await resultsStatus(fixture.env).json(), { open: false, publication: 'off' });
    for (const operation of ['search', 'result', 'reset']) {
      const reply = await fixture.call({ operation, ref: 'a'.repeat(32) });
      assert.equal(reply.response.status, 403); assert.deepEqual(reply.data, { code: 'UNPUBLISHED' });
      assert.equal(reply.cookie, undefined);
    }
    assert.equal((await fixture.challenge()).response.status, 403);
    assert.equal(fixture.upstream.calls.length, 0);
  }
});
test('provisional and final are independent of every Hall Ticket release flag', async () => {
  for (const publication of ['provisional', 'final']) {
    const upstream = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: publication } });
    const fixture = resultsPortalFixture({ upstream, env: { MAHAVIRAA_RESULTS_PUBLICATION: publication,
      MAHAVIRAA_HALL_TICKET_PUBLICATION: 'off', MAHAVIRAA_HALL_TICKET_MODE: 'off', MAHAVIRAA_LIVE_PDF_RELEASE: 'false' } });
    assert.deepEqual(await resultsStatus(fixture.env).json(), { open: true, publication });
    const found = await fixture.search({ seat: '000101' });
    assert.equal(found.response.status, 200);
    assert.deepEqual(Object.keys(found.data.matches[0]).sort(), ['admissionStandard', 'medium', 'name', 'ref', 'seat']);
    assert.ok(found.cookie.startsWith('__Host-mahaviraa-results-public='));
    const selected = await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie });
    assert.equal(selected.response.status, 200); assert.equal(selected.data.result.publication, publication);
    assert.equal(selected.data.result.marks, 80);
    assert.match(selected.response.headers.get('set-cookie'), /Secure; HttpOnly; SameSite=Strict/);
    assert.equal(selected.response.headers.get('cache-control'), 'private, no-store');
  }
});
test('Apps Script off and mismatched publication fail before reading any sheet data', async () => {
  for (const publication of [undefined, 'off', 'final']) {
    const fixture = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: publication } });
    const request = signedRequest(secret, 'synthetic', 'search', { seat: '000101', publication: 'provisional' });
    assert.equal(fixture.post(JSON.stringify(request)).error, 'UNPUBLISHED');
    assert.equal(fixture.reads.length, 0);
  }
});
test('CAPTCHA is mandatory, single-use, case-insensitive, expiring, and checked before upstream', async () => {
  const fixture = resultsPortalFixture();
  assert.equal((await fixture.call({ operation: 'search', seat: '000101' })).data.code, 'CAPTCHA_FAILED');
  const first = await fixture.challenge();
  assert.equal((await fixture.call({ operation: 'search', seat: '000101', captcha: { token: first.token, answer: '!!!!!!' } })).data.code, 'CAPTCHA_FAILED');
  assert.equal((await fixture.call({ operation: 'search', seat: '000101', captcha: { token: first.token, answer: first.answer } })).data.code, 'CAPTCHA_EXPIRED');
  assert.equal(fixture.upstream.calls.length, 0);
  const next = await fixture.challenge();
  const body = { operation: 'search', seat: '000101', captcha: { token: next.token, answer: next.answer.toLowerCase() } };
  const results = await Promise.all([fixture.call(body), fixture.call(body)]);
  assert.deepEqual(results.map(value => value.response.status).sort(), [200, 403]);
  const expired = await fixture.challenge(); fixture.advance(120001);
  assert.equal((await fixture.call({ operation: 'search', seat: '000101', captcha: { token: expired.token, answer: expired.answer } })).data.code, 'CAPTCHA_EXPIRED');
});
test('grant rejects unauthenticated, foreign, tampered and expired selections', async () => {
  const fixture = resultsPortalFixture();
  assert.equal((await fixture.call({ operation: 'result', ref: 'a'.repeat(32) })).data.code, 'VERIFICATION_REQUIRED');
  const found = await fixture.search();
  const ref = found.data.matches[0].ref;
  assert.equal((await fixture.call({ operation: 'result', ref: 'a'.repeat(32) }, { cookie: found.cookie })).data.code, 'ACCESS_DENIED');
  const foreign = await fixture.search({ seat: '000103' });
  assert.equal((await fixture.call({ operation: 'result', ref }, { cookie: foreign.cookie })).data.code, 'ACCESS_DENIED');
  const tampered = found.cookie.slice(0, -10) + 'AAAAAAAAAA';
  assert.equal((await fixture.call({ operation: 'result', ref }, { cookie: tampered })).data.code, 'VERIFICATION_REQUIRED');
  fixture.advance(300001);
  assert.equal((await fixture.call({ operation: 'result', ref }, { cookie: found.cookie })).data.code, 'VERIFICATION_EXPIRED');
});
test('Hall Ticket CAPTCHA, grants and cookies cannot authorize Results, or vice versa', () => {
  const hall = publicHallTicketConfig({ NODE_ENV: 'production', MAHAVIRAA_HALL_TICKET_PUBLICATION: 'public-lookup',
    MAHAVIRAA_LIVE_PDF_RELEASE: 'true', MAHAVIRAA_HALL_TICKET_MODE: 'live', MAHAVIRAA_LIVE_DATASET: 'mahaviraa',
    MAHAVIRAA_HALL_TICKET_ORIGIN: resultEnv.MAHAVIRAA_RESULTS_ORIGIN, MAHAVIRAA_VERIFICATION_SESSION_SECRET: 'd4'.repeat(32),
    MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET: 'e5'.repeat(32) });
  const results = resultsConfig(resultEnv), time = Date.now();
  const hallChallenge = issueCaptcha(hall, time), resultChallenge = issueCaptcha(results, time);
  assert.equal(checkCaptcha(results, hallChallenge.token, hallChallenge.answer, time).code, 'CAPTCHA_FAILED');
  assert.equal(checkCaptcha(hall, resultChallenge.token, resultChallenge.answer, time).code, 'CAPTCHA_FAILED');
  const grant = newGrant([{ ref: 'a'.repeat(32), studentRef: 'b'.repeat(64) }], time);
  assert.equal(readGrant(results, sealGrant(hall, grant, time), time).code, 'VERIFICATION_REQUIRED');
  assert.equal(readGrant(hall, sealGrant(results, grant, time), time).code, 'VERIFICATION_REQUIRED');
  const renamed = sealGrant(results, grant, time).replace('__Host-mahaviraa-results-public', '__Host-mahaviraa-hall-ticket-public');
  assert.equal(readGrant(hall, renamed, time).code, 'VERIFICATION_REQUIRED');
});
test('unpublishing and stage changes invalidate access, including in-flight requests', async () => {
  const fixture = resultsPortalFixture();
  const found = await fixture.search();
  fixture.env.MAHAVIRAA_RESULTS_PUBLICATION = 'off';
  assert.deepEqual((await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie })).data, { code: 'UNPUBLISHED' });
  fixture.env.MAHAVIRAA_RESULTS_PUBLICATION = 'final';
  assert.equal((await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie })).data.code, 'VERIFICATION_REQUIRED');
  const upstream = resultsScriptFixture(); let active;
  active = resultsPortalFixture({ upstream, transport: async (url, init) => {
    const response = await upstream.transport(url, init); active.env.MAHAVIRAA_RESULTS_PUBLICATION = 'off'; return response;
  } });
  assert.deepEqual((await active.search()).data, { code: 'UNPUBLISHED' });
});
test('absent, pending and office-review return no marks, scholarship or rank', async () => {
  const fixture = resultsPortalFixture();
  for (const [seat, status] of [['000102', 'absent'], ['000103', 'pending'], ['000104', 'office-review']]) {
    const found = await fixture.search({ seat });
    const reply = await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie });
    assert.equal(reply.data.result.status, status);
    for (const key of ['marks', 'maximum', 'scholarship', 'rank', 'studentRef']) assert.equal(Object.hasOwn(reply.data.result, key), false);
  }
});
test('reassigned and newly duplicated seats invalidate an earlier selection', async () => {
  for (const duplicate of [true, false]) {
    const fixture = resultsPortalFixture();
    const found = await fixture.search({ seat: '000101' });
    if (duplicate) fixture.upstream.rows.push(fictionalRow({ seat: '000101' }));
    else fixture.upstream.rows[1][1] = 'Fictional Replacement';
    const result = await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie });
    assert.deepEqual(result.data, { code: 'RESULT_UNAVAILABLE' });
  }
});
test('selected row is revalidated if reassigned during its result-cell read', async () => {
  const upstream = resultsScriptFixture({ beforeRead({ range, rows }) {
    if (range.endsWith('!B2:B2')) rows[1][1] = 'Fictional Replacement';
  } });
  const fixture = resultsPortalFixture({ upstream });
  const found = await fixture.search({ seat: '000101' });
  assert.equal((await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie })).data.code, 'RESULT_UNAVAILABLE');
});
test('cross-origin, wrong-host, cross-site, oversized and extra-field requests fail', async () => {
  const fixture = resultsPortalFixture();
  assert.equal((await fixture.challenge({ requestOrigin: 'https://foreign.example.invalid' })).response.status, 403);
  assert.equal((await fixture.challenge({ headers: { host: 'foreign.example.invalid' } })).response.status, 403);
  assert.equal((await fixture.call({ operation: 'reset' }, { requestOrigin: 'https://foreign.example.invalid' })).data.code, 'ACCESS_DENIED');
  assert.equal((await fixture.call({ operation: 'reset' }, { headers: { 'sec-fetch-site': 'cross-site' } })).data.code, 'ACCESS_DENIED');
  assert.equal((await fixture.call({ operation: 'reset', extra: true })).data.code, 'INVALID_INPUT');
  assert.equal((await fixture.call({ operation: 'reset', extra: 'a'.repeat(9000) })).data.code, 'INVALID_INPUT');
  assert.equal((await fixture.call({ operation: 'reset' }, { headers: { 'content-type': 'text/plain' } })).data.code, 'INVALID_INPUT');
});
test('per-instance rates fail closed and reset clears only Results cookie', async () => {
  const fixture = resultsPortalFixture();
  const reset = await fixture.call({ operation: 'reset' });
  assert.match(reset.response.headers.get('set-cookie'), /^__Host-mahaviraa-results-public=; Max-Age=0;/);
  for (let index = 0; index < 45; index++) assert.equal((await fixture.challenge()).response.status, 200);
  assert.equal((await fixture.challenge()).response.status, 429);
});
test('configuration rejects reused secrets, invalid origins/endpoints and synthetic production', () => {
  for (const override of [
    { MAHAVIRAA_RESULTS_SESSION_SECRET: secret }, { MAHAVIRAA_VERIFICATION_SESSION_SECRET: resultEnv.MAHAVIRAA_RESULTS_SESSION_SECRET },
    { MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET: secret }, { MAHAVIRAA_RESULTS_SESSION_SECRET: 'short' },
    { MAHAVIRAA_RESULTS_ORIGIN: 'https://results.example.invalid/path' },
    { MAHAVIRAA_RESULTS_APPS_SCRIPT_URL: 'https://evil.example.invalid/exec' },
    { MAHAVIRAA_RESULTS_APPS_SCRIPT_URL: resultEnv.MAHAVIRAA_RESULTS_APPS_SCRIPT_URL + '?secret=bad' },
    { NODE_ENV: 'production' },
  ]) {
    assert.throws(() => resultsConfig({ ...resultEnv, ...override }));
  }
});
test('upstream redirects are allowlisted; malformed/oversized/errors return no student data', async () => {
  for (const redirect of ['https://script.googleusercontent.com/macros/echo?fixture=1', 'https://evil.example.invalid/leak']) {
    const upstream = resultsScriptFixture({ redirect });
    const fixture = resultsPortalFixture({ upstream });
    const result = await fixture.search();
    assert.equal(result.response.status, redirect.includes('googleusercontent') ? 200 : 503);
    if (!redirect.includes('googleusercontent')) assert.equal(upstream.calls.length, 1);
  }
  for (const transport of [async () => Response.json({ ok: true, dataset: 'wrong', data: {} }),
    async () => new Response('private-upstream-failure', { status: 500 }),
    async () => new Response('x'.repeat(70000), { headers: { 'content-type': 'application/json' } }),
    async () => { throw new DOMException('private-timeout-details', 'TimeoutError'); }]) {
    const fixture = resultsPortalFixture({ transport });
    const result = await fixture.search();
    assert.deepEqual(result.data, { code: 'UNAVAILABLE' }); assert.equal(result.cookie, undefined);
  }
});
test('upstream result validation and summary stripping reject mismatched records', async () => {
  const upstream = resultsScriptFixture();
  const service = createResultsService({ env: resultEnv, transport: async (url, init) => {
    const response = await upstream.transport(url, init);
    const envelope = await response.json();
    if (envelope.data?.matches) envelope.data.matches[0].marks = 'private-extra-score';
    if (envelope.data?.student) envelope.data.student.studentRef = 'a'.repeat(64);
    return Response.json(envelope);
  } });
  const found = await service.search({ seat: '000101' });
  assert.equal(found.matches[0].marks, undefined);
  await assert.rejects(() => service.result(found.matches[0].studentRef), error => error.code === 'UNAVAILABLE');
});

test('all ten capped matches fit an encrypted grant and remain selectable without score exposure in search', async () => {
  const fixture = resultsPortalFixture();
  for (let index = 0; index < 12; index++) fixture.upstream.rows.push(fictionalRow({ name: `Fictional Mira Extra ${index}`, seat: `000E${index}` }));
  const found = await fixture.search({ name: 'Mira' });
  assert.equal(found.data.matches.length, 10); assert.equal(found.data.truncated, true);
  assert.ok(found.cookie.length < 2400);
  for (const match of found.data.matches) {
    assert.equal(match.marks, undefined);
    const selected = await fixture.call({ operation: 'result', ref: match.ref }, { cookie: found.cookie });
    assert.equal(selected.response.status, 200); assert.equal(selected.data.result.seat, match.seat);
  }
});
