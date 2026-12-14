import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedDriveDestination, createLiveHallTicketPortal } from '../lib/server/hall-ticket-portal.mjs';
import { issueSession, readSession, sessionCookieName, sessionLifetime, verificationConfig } from '../lib/server/hall-ticket-verification.mjs';
import { createDemoHallTicketHandler } from '../lib/hall-ticket-demo-api.mjs';
import { emptyFilters } from '../lib/hall-ticket.mjs';
import { phaseEnv, verificationFixture } from './fixtures/hall-ticket-verification.mjs';

const query = { operation: 'search', name: 'Tara Fixture', filters: emptyFilters };
const goodPdf = { MAHAVIRAA_LIVE_PDF_RELEASE: 'true' };

async function selectFirst(fixture, name = query.name) {
  const cookie = await fixture.verify();
  const { data } = await fixture.call({ ...query, name }, { cookie });
  const { ref } = data.matches[0];
  const result = await fixture.call({ operation: 'ticket', ref }, { cookie });
  return { cookie, ref, result };
}

test('successful Siteverify issues an HttpOnly secure session without returning a proof or record data', async () => {
  const fixture = verificationFixture();
  const response = await fixture.call({ operation: 'verify', token: 'local-fixture-token' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { verified: true });
  const setCookie = response.headers.get('set-cookie');
  assert.match(setCookie, /^__Host-mahaviraa-hall-ticket=/);
  for (const attribute of ['Max-Age=900', 'Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/']) assert.ok(setCookie.includes(attribute));
  assert.doesNotMatch(setCookie, /Domain=|fixture-token|Tara/);
  const cookie = setCookie.split(';')[0];
  const { session } = readSession(verificationConfig(phaseEnv), cookie, fixture.now());
  assert.deepEqual(Object.keys(session).sort(), ['expiresAt', 'id', 'issuedAt', 'purpose', 'scope', 'version']);
  assert.equal(session.expiresAt - session.issuedAt, sessionLifetime);
  assert.equal(fixture.upstream.calls.length, 0);
  const replay = await fixture.call({ operation: 'verify', token: 'local-fixture-token' });
  assert.equal(replay.status, 403);
  assert.equal(replay.data.code, 'CAPTCHA_EXPIRED');
  assert.equal(fixture.challenges.length, 1);
});

test('concurrent verification attempts redeem the same challenge at most once', async () => {
  const fixture = verificationFixture();
  const payload = { operation: 'verify', token: 'simultaneous-fixture-challenge' };
  const responses = await Promise.all([fixture.call(payload), fixture.call(payload)]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 403]);
  assert.equal(responses.filter(response => response.headers.has('set-cookie')).length, 1);
  assert.equal(fixture.challenges.length, 1);
});

test('incorrect, expired, malformed, mismatched and unavailable Siteverify results never issue cookies', async () => {
  const cases = [
    [{ success: false, 'error-codes': ['invalid-input-response'] }, 'CAPTCHA_FAILED'],
    [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, 'CAPTCHA_EXPIRED'],
    [{ success: false, 'error-codes': ['internal-error'] }, 'UNAVAILABLE'],
    [{ success: 'true' }, 'UNAVAILABLE'],
    [{ success: true, challenge_ts: 'not-a-date' }, 'UNAVAILABLE'],
    [{ success: true, hostname: 'another.example.invalid' }, 'CAPTCHA_FAILED'],
    [{ success: true, action: 'another-action' }, 'CAPTCHA_FAILED'],
    [{ success: true, challenge_ts: '2026-12-12T03:55:00Z' }, 'CAPTCHA_EXPIRED'],
  ];
  for (const [value, code] of cases) {
    const fixture = verificationFixture({ siteverify: valid => Response.json({ ...valid, ...value }) });
    const result = await fixture.call({ operation: 'verify', token: 'synthetic-token' });
    assert.deepEqual(result.data, { code });
    assert.equal(result.headers.get('set-cookie'), null);
    assert.equal(fixture.upstream.calls.length, 0);
  }
});

test('timeouts, network errors and non-JSON Siteverify replies fail closed', async () => {
  const cases = [
    () => { throw new Error('Private upstream detail'); },
    () => new Response('<html/>'),
    (_valid, signal) => new Promise((resolve, reject) => {
      const fallback = setTimeout(() => resolve(Response.error()), 1000);
      signal.addEventListener('abort', () => { clearTimeout(fallback); reject(signal.reason); }, { once: true });
    }),
  ];
  for (const siteverify of cases) {
    const fixture = verificationFixture({ siteverify, siteverifyTimeout: 10 });
    const failure = await fixture.call({ operation: 'verify', token: 'offline-fixture-challenge' });
    assert.equal(failure.status, 503);
    assert.deepEqual(failure.data, { code: 'UNAVAILABLE' });
    assert.equal(failure.headers.get('set-cookie'), null);
  }
});

test('production and incomplete configurations cannot fall back to mock, Cloudflare test keys or Genius credentials', async () => {
  for (const settings of [
    { MAHAVIRAA_TURNSTILE_SECRET_KEY: '' }, { MAHAVIRAA_TURNSTILE_SITE_KEY: '' },
    { MAHAVIRAA_HALL_TICKET_ORIGIN: 'http://mahaviraa.example.invalid' },
    { MAHAVIRAA_HALL_TICKET_ORIGIN: 'https://mahaviraa.example.invalid/subpath' },
    { MAHAVIRAA_VERIFICATION_SESSION_SECRET: phaseEnv.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET },
    { MAHAVIRAA_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
    { MAHAVIRAA_TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' },
    { NODE_ENV: 'production' }, { MAHAVIRAA_LIVE_DATASET: 'genius360' },
    { MAHAVIRAA_TURNSTILE_SECRET_KEY: undefined, HALL_TICKET_TURNSTILE_SECRET: 'other-exam-fixture-key' },
  ]) assert.equal(verificationFixture({ settings }).portal, null);
  assert.equal(createLiveHallTicketPortal({ env: phaseEnv }), null);
  for (const env of [phaseEnv, { ...phaseEnv, NODE_ENV: 'production', MAHAVIRAA_HALL_TICKET_MODE: 'mock' }]) {
    const handle = createDemoHallTicketHandler({ env });
    const response = await handle(new Request('http://localhost/api/hall-ticket', { method: 'POST', body: '{"operation":"verify"}' }));
    assert.equal(response.status, 503);
  }
});

test('live sessions expire, reject tampering and never cross environments or origins', async () => {
  const fixture = verificationFixture();
  const cookie = await fixture.verify();
  for (const invalid of [cookie.slice(0, -2) + 'zz', cookie + '; ' + cookie, `${sessionCookieName}=mock-proof`, undefined]) {
    const response = await fixture.call({ ...query, proof: 'mock-proof' }, { cookie: invalid });
    assert.equal(response.data.code, 'VERIFICATION_REQUIRED');
  }
  const config = verificationConfig(phaseEnv);
  const { token } = issueSession(config, fixture.now());
  const sessionCookie = `${sessionCookieName}=${token}`;
  assert.equal(readSession({ ...config, scope: 'a-different-environment' }, sessionCookie, fixture.now()).code, 'VERIFICATION_REQUIRED');
  assert.equal((await fixture.call(query, { cookie, requestOrigin: 'https://cross-site.example.invalid' })).data.code, 'ACCESS_DENIED');
  fixture.advance(sessionLifetime);
  assert.equal((await fixture.call(query, { cookie })).data.code, 'VERIFICATION_EXPIRED');
  assert.equal(fixture.upstream.calls.length, 0);
  const refreshed = await fixture.verify('new-local-challenge');
  assert.equal((await fixture.call(query, { cookie: refreshed })).data.matches.length, 2);
});

test('verification and search enforce shared limits and invalid tokens and storage failure stop before upstream', async () => {
  const fixture = verificationFixture();
  for (let number = 0; number < 8; number++) await fixture.verify(`synthetic-${number}`);
  const blocked = await fixture.call({ operation: 'verify', token: 'another-challenge' });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.equal(fixture.challenges.length, 8);

  const search = verificationFixture();
  const cookie = await search.verify();
  for (let number = 0; number < 8; number++) assert.equal((await search.call(query, { cookie })).status, 200);
  assert.equal((await search.call(query, { cookie })).status, 429);
  assert.equal(search.upstream.calls.length, 8);

  const invalid = verificationFixture();
  assert.equal((await invalid.call({ operation: 'verify', token: 'x'.repeat(2049) })).data.code, 'CAPTCHA_FAILED');
  assert.equal(invalid.challenges.length, 0);
  const failed = verificationFixture({ storeOverrides: { consume: async () => { throw new Error('distributed store unavailable'); } } });
  assert.equal((await failed.call({ operation: 'verify', token: 'fixture-only' })).status, 503);
  assert.equal(failed.challenges.length, 0);
});

test('authorization filters matches and rejects forged, unauthorized, or stale selections', async () => {
  let authorized = true;
  const fixture = verificationFixture({ decisions: { allowRecord: () => authorized } });
  const cookie = await fixture.verify();
  const search = await fixture.call(query, { cookie });
  const [first] = search.data.matches;
  assert.equal(first.studentRef, undefined);
  assert.equal((await fixture.call({ operation: 'ticket', ref: 'a'.repeat(32) }, { cookie })).data.code, 'ACCESS_DENIED');
  // A search with indistinguishable names contains no provably authorized individual record.
  assert.deepEqual((await fixture.call({ ...query, name: 'Riya Fixture' }, { cookie })).data.matches, []);
  assert.equal((await fixture.call({ operation: 'ticket', ref: first.ref }, { cookie })).data.code, 'ACCESS_DENIED');
  const fresh = await fixture.call(query, { cookie });
  authorized = false;
  assert.equal((await fixture.call({ operation: 'ticket', ref: fresh.data.matches[0].ref }, { cookie })).status, 403);
  assert.deepEqual((await fixture.call(query, { cookie })).data.matches, []);
});

test('a released synthetic PDF stays private until a verified, authorized selection requests it', async () => {
  const fixture = verificationFixture({ settings: goodPdf, released: true });
  const { cookie, ref, result } = await selectFirst(fixture);
  assert.equal(result.status, 200);
  assert.equal(result.data.ticket.seat, '000201');
  assert.deepEqual(result.data.ticket.download, { status: 'available', href: `/api/hall-ticket/pdf/${ref}` });
  assert.doesNotMatch(JSON.stringify(result.data), /drive\.google|OFFLINE_TEST_ID|studentRef/);
  const link = await fixture.call({}, { cookie, ref });
  assert.equal(link.status, 200);
  assert.equal(link.headers.get('referrer-policy'), 'no-referrer');
  const url = new URL(link.data.destination);
  assert.equal(url.searchParams.get('resourcekey'), '0-Offline_Key');
  assert.equal(url.searchParams.get('id'), 'OFFLINE_TEST_ID_000201');
  const reset = await fixture.call({ operation: 'reset' }, { cookie });
  assert.match(reset.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await fixture.call({}, { cookie, ref })).data.code, 'VERIFICATION_REQUIRED');
});

test('PDF delivery rechecks release approval, record policy, session expiry and the selected result', async () => {
  for (const options of [{ settings: goodPdf }, { released: true }]) {
    const fixture = verificationFixture(options);
    const { ref, cookie, result } = await selectFirst(fixture);
    assert.deepEqual(result.data.ticket.download, { status: 'not-released' });
    assert.equal((await fixture.call({}, { cookie, ref })).data.code, 'NOT_RELEASED');
  }
  let approved = true;
  const fixture = verificationFixture({ settings: goodPdf, released: true, decisions: { allowDownload: () => approved } });
  const { ref, cookie } = await selectFirst(fixture);
  approved = false;
  assert.equal((await fixture.call({}, { cookie, ref })).data.code, 'ACCESS_DENIED');
  approved = true;
  assert.equal((await fixture.call({}, { cookie, ref: 'a'.repeat(32) })).data.code, 'ACCESS_DENIED');
  await fixture.call(query, { cookie });
  assert.equal((await fixture.call({}, { cookie, ref })).data.code, 'ACCESS_DENIED');
  fixture.advance(sessionLifetime);
  assert.equal((await fixture.call({}, { cookie, ref })).data.code, 'VERIFICATION_EXPIRED');
});

test('missing PDF and unsafe destinations remain unavailable', async () => {
  const fixture = verificationFixture({ settings: goodPdf, released: true });
  const { ref, cookie, result } = await selectFirst(fixture, 'Kira Fixture');
  assert.deepEqual(result.data.ticket.download, { status: 'pdf-unavailable' });
  assert.equal((await fixture.call({}, { cookie, ref })).data.code, 'PDF_UNAVAILABLE');
  for (const url of [
    'https://drive.google.com.bad.invalid/uc?export=download&id=fixture_id_000',
    'https://drive.google.com/uc?export=download&id=fixture_id_000&next=https://bad.invalid',
    'https://drive.google.com/uc?export=download&id=fixture_id_000&resourcekey=bad%20key',
    'https://drive.google.com/uc?export=download&id=fixture_id_000&id=other_fixture_000',
    'https://drive.google.com/uc?export=download&id=fixture_id_000#fragment',
    'https://user@drive.google.com/uc?export=download&id=fixture_id_000',
    'http://drive.google.com/uc?export=download&id=fixture_id_000',
  ]) assert.equal(approvedDriveDestination(url), null);
});
