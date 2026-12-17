import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedDriveDestination } from '../lib/server/hall-ticket-portal.mjs';
import { createPublicHallTicketPortal } from '../lib/server/hall-ticket-public.mjs';
import { publicHallTicketConfig } from '../lib/server/hall-ticket-public-security.mjs';
import { issueSession, readSession, sessionCookieName, sessionLifetime } from '../lib/server/hall-ticket-verification.mjs';
import { localAcceptanceConfig } from '../lib/server/hall-ticket-local-policy.mjs';
import { phaseEnv, verificationFixture } from './fixtures/hall-ticket-verification.mjs';
import { rankedRows } from './fixtures/apps-script.mjs';

const query = { seat: '000201' };
const searchBody = (token, answer, fields = query) => ({ operation: 'search', ...fields, captcha: { token, answer } });
const tampered = value => (value[0] === '0' ? '1' : '0') + value.slice(1);

async function selectFirst(fixture, criteria = query) {
  const search = await fixture.search(criteria);
  assert.equal(search.status, 200);
  const { ref } = search.data.matches[0];
  const result = await fixture.call({ operation: 'ticket', ref }, { cookie: search.cookie });
  return { search, ref, result, cookie: result.cookie };
}

test('issues a six-character challenge without a plaintext answer in the image response headers or a JSON payload', async () => {
  const fixture = verificationFixture();
  const first = await fixture.challenge();
  const second = await fixture.challenge();
  assert.equal(first.response.status, 200);
  assert.equal(first.response.headers.get('content-type'), 'image/png');
  assert.deepEqual([...new Uint8Array(await first.response.arrayBuffer())], [137, 80, 78, 71]);
  assert.match(first.answer, /^[A-Z0-9]{6}$/);
  assert.equal(first.token.split('.').length, 4);
  assert.notEqual(first.token, second.token);
  assert.equal(first.token.includes(first.answer), false);
  assert.equal(first.response.headers.has('set-cookie'), false);
  assert.equal(fixture.upstream.calls.length, 0);
});

test('verifies the CAPTCHA case-insensitively and opens a Secure HttpOnly result grant', async () => {
  const fixture = verificationFixture();
  const { token, answer } = await fixture.challenge();
  const result = await fixture.call(searchBody(token, ' ' + answer.toLowerCase() + ' '));
  assert.equal(result.status, 200);
  assert.equal(result.data.matches[0].seat, '000201');
  const cookie = result.headers.get('set-cookie');
  assert.match(cookie, /^__Host-mahaviraa-hall-ticket-public=/);
  for (const flag of ['Max-Age=300', 'Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/']) assert.ok(cookie.includes(flag));
  assert.doesNotMatch(cookie, /Domain=|Tara|000201/);
  assert.equal(fixture.upstream.calls.length, 1);
});

test('rejects incorrect, expired, tampered and fabricated CAPTCHA challenges before Apps Script', async () => {
  const fixture = verificationFixture();
  const { token, answer } = await fixture.challenge();
  for (const bad of [undefined, 'text', tampered(token), token.slice(0, -1), token + '.x']) {
    assert.equal((await fixture.call(searchBody(bad, answer))).data.code, 'CAPTCHA_FAILED');
  }
  assert.equal((await fixture.call(searchBody(token, answer === 'ZZZZZZ' ? 'AAAAAA' : 'ZZZZZZ'))).data.code, 'CAPTCHA_FAILED');
  assert.equal((await fixture.call(searchBody(token, answer))).data.code, 'CAPTCHA_EXPIRED');
  const expiring = await fixture.challenge();
  fixture.advance(120_000);
  assert.equal((await fixture.call(searchBody(expiring.token, expiring.answer))).data.code, 'CAPTCHA_EXPIRED');
  assert.equal(fixture.upstream.calls.length, 0);
});

test('single-instance replay protection redeems concurrent copies once', async () => {
  const fixture = verificationFixture();
  const { token, answer } = await fixture.challenge();
  const responses = await Promise.all([fixture.call(searchBody(token, answer)), fixture.call(searchBody(token, answer))]);
  assert.deepEqual(responses.map(result => result.status).sort(), [200, 403]);
  assert.equal(responses.find(result => result.status === 403).data.code, 'CAPTCHA_EXPIRED');
  assert.equal(fixture.upstream.calls.length, 1);
});

test('production requires an explicit publication decision, release opt-in, valid independent secret and HTTPS origin', () => {
  for (const settings of [
    { MAHAVIRAA_HALL_TICKET_PUBLICATION: '' }, { MAHAVIRAA_LIVE_PDF_RELEASE: 'false' },
    { MAHAVIRAA_VERIFICATION_SESSION_SECRET: '' }, { MAHAVIRAA_VERIFICATION_SESSION_SECRET: phaseEnv.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET },
    { MAHAVIRAA_HALL_TICKET_ORIGIN: 'https://mahaviraa.example.invalid/path' },
    { MAHAVIRAA_HALL_TICKET_ORIGIN: 'http://127.0.0.1:1234' },
    { MAHAVIRAA_APPS_SCRIPT_URL: 'https://invalid.example/script' },
    { MAHAVIRAA_LIVE_DATASET: 'synthetic' }, { MAHAVIRAA_DEMO: 'true' }, { MAHAVIRAA_HALL_TICKET_MODE: 'off' },
  ]) {
    assert.throws(() => {
      const portal = createPublicHallTicketPortal({ env: { ...phaseEnv, NODE_ENV: 'production', MAHAVIRAA_LIVE_DATASET: 'mahaviraa', ...settings } });
      if (!portal) throw new Error('disabled');
    }, /disabled|UNAVAILABLE/);
  }
  const production = { ...phaseEnv, NODE_ENV: 'production', MAHAVIRAA_LIVE_DATASET: 'mahaviraa' };
  const portal = createPublicHallTicketPortal({ env: production });
  assert.equal(portal.servesHost('mahaviraa.example.invalid'), true);
  assert.equal(portal.servesHost('preview.example.invalid'), false);
  assert.equal(localAcceptanceConfig(production), null);
});

test('rejects cross-origin challenges, mutations, malformed bodies and unauthenticated selection', async () => {
  const fixture = verificationFixture();
  for (const options of [
    { requestOrigin: 'https://other.example.invalid' },
    { url: 'https://other.example.invalid/api/hall-ticket/challenge' },
    { headers: { 'sec-fetch-site': 'cross-site' } },
    { headers: { host: 'preview.example.invalid' } },
  ]) assert.equal((await fixture.challenge(options)).response.status, 403);
  assert.equal((await fixture.challenge({ url: 'http://localhost/api/hall-ticket/challenge', headers: { host: 'mahaviraa.example.invalid' } })).response.status, 200);
  assert.equal((await fixture.call({ operation: 'verify' })).status, 400);
  assert.equal((await fixture.call({ operation: 'ticket', ref: '0'.repeat(32) })).data.code, 'VERIFICATION_REQUIRED');
  assert.equal((await fixture.call({ operation: 'search' }, { requestOrigin: 'https://other.example.invalid' })).status, 403);
  assert.equal((await fixture.call({ operation: 'search', data: 'x'.repeat(9000) })).status, 400);
  assert.equal(fixture.upstream.calls.length, 0);
});

test('keeps bounded challenge and search rates per Vercel source and ignores caller-supplied forwarding overrides', async () => {
  const fixture = verificationFixture({ settings: { VERCEL: '1' } });
  const source = { 'x-vercel-forwarded-for': '192.0.2.1' };
  const { token, answer } = await fixture.challenge({ headers: source });
  for (let index = 0; index < 24; index++) {
    const response = await fixture.call(searchBody(token, answer), { headers: { ...source, 'x-forwarded-for': '192.0.2.' + (index + 2) } });
    assert.notEqual(response.status, 429);
  }
  const blocked = await fixture.call(searchBody(token, answer), { headers: source });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.notEqual((await fixture.call(searchBody(token, answer), { headers: { 'x-vercel-forwarded-for': '192.0.2.2' } })).status, 429);
  for (let index = 1; index < 45; index++) assert.equal((await fixture.challenge({ headers: source })).response.status, 200);
  assert.equal((await fixture.challenge({ headers: source })).response.status, 429);
  assert.equal(fixture.upstream.calls.length, 1);
});

test('name-only, seat-only, combined and conflicting criteria preserve approved matching and redaction', async () => {
  const fixture = verificationFixture();
  for (const [criteria, expected] of [
    [{ name: ' tArA   FiX ' }, ['000201', '000202']],
    [{ name: 'Riya' }, ['000206', '000207']],
    [{ seat: ' 00a204 ' }, ['00A204']],
    [{ seat: '201' }, []],
    [{ name: 'mIR fIX', seat: '00a204' }, ['00A204']],
    [{ name: 'Tara', seat: '00a204' }, []],
    [{ seat: 'dup008' }, []],
    [{ name: 'Duplicate' }, []],
  ]) {
    const { status, data } = await fixture.search(criteria);
    assert.equal(status, 200);
    assert.deepEqual(data.matches.map(match => match.seat), expected);
    assert.doesNotMatch(JSON.stringify(data), /PRIVATE_|OFFLINE_|studentRef|drive\.google|0000000000/);
  }
  const broad = (await fixture.search({ name: 'Fixture' })).data;
  assert.equal(broad.matches.length, 10);
  assert.equal(broad.truncated, false);
  assert.equal((await fixture.search({})).status, 400);
});

test('ten ranked results receive usable grants and a refinement consumes a fresh CAPTCHA', async () => {
  const fixture = verificationFixture({ rows: rankedRows(), released: true });
  const { token, answer } = await fixture.challenge();
  const first = await fixture.call(searchBody(token, answer, { name: 'Patel' }));
  assert.equal(first.status, 200);
  assert.equal(first.data.matches.length, 10);
  assert.equal(first.data.truncated, true);
  const { ref } = first.data.matches.at(-1);
  const selected = await fixture.call({ operation: 'ticket', ref }, { cookie: first.cookie });
  assert.equal(selected.status, 200);
  assert.equal((await fixture.call({}, { cookie: selected.cookie, ref })).status, 200);
  const criteria = { name: 'Raj Patel', admissionStandard: '10', medium: 'Gujarati' };
  assert.equal((await fixture.call(searchBody(token, answer, criteria))).data.code, 'CAPTCHA_EXPIRED');
  const refined = await fixture.search(criteria);
  assert.deepEqual(refined.data.matches.map(match => match.name), ['Patel Raj']);
});

test('an encrypted result grant is limited to its search, rejects tampering and expires', async () => {
  const fixture = verificationFixture();
  const first = await fixture.search({ name: 'Tara' });
  const second = await fixture.search({ name: 'Kira' });
  const body = { operation: 'ticket', ref: first.data.matches[0].ref };
  assert.equal((await fixture.call(body, { cookie: second.cookie })).data.code, 'ACCESS_DENIED');
  const [name, value] = first.cookie.split('=');
  const forged = name + '=' + tampered(value);
  for (const cookie of [forged, first.cookie + '; ' + first.cookie, sessionCookieName + '=anything']) {
    assert.equal((await fixture.call(body, { cookie })).data.code, 'VERIFICATION_REQUIRED');
  }
  fixture.advance(300_000);
  assert.equal((await fixture.call(body, { cookie: first.cookie })).data.code, 'VERIFICATION_EXPIRED');
});

test('preview uses official fields and PDF requires the selected grant and both releases', async () => {
  const released = verificationFixture({ released: true });
  const { search, ref, result, cookie } = await selectFirst(released);
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.ticket, {
    name: 'Tara Fixture', seat: '000201', currentStandard: '8', admissionStandard: '9', medium: 'English',
    classroom: 'Fixture Room A1', venue: 'Fixture Venue A', examDate: '2026-12-20', sample: false,
    download: { status: 'available', href: '/api/hall-ticket/pdf/' + ref },
  });
  assert.doesNotMatch(JSON.stringify(result.data), /drive\.google|OFFLINE_TEST_ID|studentRef/);
  for (const unselected of [search.cookie, undefined]) assert.equal((await released.call({}, { cookie: unselected, ref })).status, 403);
  const download = await released.call({}, { cookie, ref });
  assert.equal(download.status, 200);
  const url = new URL(download.data.destination);
  assert.equal(url.hostname, 'drive.google.com');
  assert.equal(url.searchParams.get('id'), 'OFFLINE_TEST_ID_000201');
  assert.equal(url.searchParams.get('resourcekey'), '0-Offline_Key');
  const reset = await released.call({ operation: 'reset' }, { cookie });
  assert.match(reset.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await released.call({}, { ref })).data.code, 'VERIFICATION_REQUIRED');

  const unreleased = verificationFixture();
  const preview = await selectFirst(unreleased);
  assert.deepEqual(preview.result.data.ticket.download, { status: 'not-released' });
  assert.equal((await unreleased.call({}, { cookie: preview.cookie, ref: preview.ref })).data.code, 'NOT_RELEASED');
  assert.equal(verificationFixture({ settings: { MAHAVIRAA_LIVE_PDF_RELEASE: 'false' }, released: true }).portal, null);
});

test('reassignment and newly duplicated seats invalidate old selections at download time', async () => {
  for (const duplicate of [true, false]) {
    const fixture = verificationFixture({ released: true });
    const { ref, cookie } = await selectFirst(fixture);
    const replacement = [...fixture.upstream.rows[1]];
    replacement[1] = 'New Fictional Student';
    if (duplicate) fixture.upstream.rows.push(replacement);
    else fixture.upstream.rows[1] = replacement;
    assert.deepEqual((await fixture.call({}, { cookie, ref })).data, { code: 'TICKET_UNAVAILABLE' });
  }
});

test('missing or unsafe documents stay unavailable', async () => {
  const fixture = verificationFixture({ released: true });
  const { ref, cookie, result } = await selectFirst(fixture, { seat: '000205' });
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

test('upstream errors and timeouts return a generic response without results, secrets or a grant', async () => {
  for (const transport of [
    () => { throw new Error('Private upstream detail'); },
    () => new Response('<html/>'),
    () => { throw new DOMException('private timeout detail', 'TimeoutError'); },
  ]) {
    const fixture = verificationFixture({ transport });
    const result = await fixture.search(query);
    assert.equal(result.status, 503);
    assert.deepEqual(result.data, { code: 'UNAVAILABLE' });
    assert.equal(result.cookie, undefined);
  }
});

test('the restricted local operator cookie still rejects tampering, cross-scope cookies and expiry', () => {
  const config = { scope: 'fixture-only', sessionSecret: '1a'.repeat(32) };
  const now = new Date('2026-12-12T04:00:00Z').valueOf();
  const { token, session } = issueSession(config, now);
  const cookie = sessionCookieName + '=' + token;
  assert.deepEqual(readSession(config, cookie, now), { session });
  assert.equal(readSession(config, sessionCookieName + '=' + tampered(token), now).code, 'VERIFICATION_REQUIRED');
  assert.equal(readSession(config, cookie + '; ' + cookie, now).code, 'VERIFICATION_REQUIRED');
  assert.equal(readSession({ ...config, scope: 'another-scope' }, cookie, now).code, 'VERIFICATION_REQUIRED');
  assert.equal(readSession(config, cookie, now + sessionLifetime).code, 'VERIFICATION_EXPIRED');
  assert.equal(publicHallTicketConfig({ ...phaseEnv, MAHAVIRAA_HALL_TICKET_PUBLICATION: 'off' }), null);
});
