import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveHallTicketService, LiveHallTicketError, signedRequest } from '../lib/server/hall-ticket-live.mjs';
import { createDemoHallTicketHandler } from '../lib/hall-ticket-demo-api.mjs';
import { liveEnv, scriptFixture, secret } from './fixtures/apps-script.mjs';

const code = expected => error => error instanceof LiveHallTicketError && error.code === expected;
const context = { token: 'fixture-session' };
const policy = {
  validateSession: candidate => candidate?.token === 'fixture-session' ? candidate : null,
  rateLimit: () => true,
  authorize: () => true,
  isSelectedRegistration: ({ input, session }) => input.studentRef === session.selected,
  approveDownload: () => true,
};

function service(fixture, overrides = {}) {
  return createLiveHallTicketService({ env: liveEnv, policy, transport: fixture.transport, ...overrides });
}

const query = (name, filters = {}) => ({ name, filters });

test('Apps Script verifies the exact signed payload and scopes it to a fresh nonce and dataset', () => {
  const fixture = scriptFixture();
  const signed = (operation = 'health', dataset = 'synthetic', timestamp = fixture.clock) =>
    signedRequest(secret, dataset, operation, {}, { timestamp });
  const envelope = signed();
  const reply = fixture.post(JSON.stringify(envelope));
  assert.equal(reply.ok, true);
  assert.equal(reply.data.headersValid, true);
  assert.equal(fixture.post(JSON.stringify(envelope)).error, 'REPLAYED');
  assert.equal(fixture.post(JSON.stringify({ ...envelope, payload: envelope.payload.replace('health', 'search') })).error, 'UNAUTHORIZED');
  assert.equal(fixture.post(JSON.stringify(signed('health', 'synthetic', fixture.clock - 90000))).error, 'UNAUTHORIZED');
  assert.equal(fixture.post(JSON.stringify(signed('health', 'synthetic', fixture.clock + 10001))).error, 'UNAUTHORIZED');
  assert.equal(fixture.post(JSON.stringify(signed('health', 'mahaviraa'))).error, 'DATASET_MISMATCH');
  assert.equal(fixture.post(JSON.stringify(signed('other'))).error, 'INVALID_INPUT');
  for (const body of ['{ bad JSON', '{"signature":true}', 'x'.repeat(8193)]) assert.equal(fixture.post(body).error, 'UNAUTHORIZED');
  assert.equal(fixture.reads.length, 1);
});

test('missing live configuration and invalid endpoints fail before any transport call', () => {
  const fixture = scriptFixture();
  for (const override of [
    { MAHAVIRAA_HALL_TICKET_MODE: undefined }, { MAHAVIRAA_HALL_TICKET_MODE: 'mock' },
    { MAHAVIRAA_LIVE_DATASET: 'genius360' }, { NODE_ENV: 'production' },
    { MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET: '' }, { MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET: 'short' },
    { MAHAVIRAA_APPS_SCRIPT_URL: 'http://script.google.com/macros/s/example/exec' },
    { MAHAVIRAA_APPS_SCRIPT_URL: 'https://script.google.com.evil.invalid/macros/s/example/exec' },
    { MAHAVIRAA_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/example/dev' },
  ]) assert.throws(() => service(fixture, { env: { ...liveEnv, ...override } }), code('UNAVAILABLE'));
  assert.equal(fixture.calls.length, 0);
});

test('health returns aggregate diagnostics through the expected Google redirect without forwarding the signature', async () => {
  const fixture = scriptFixture({ redirect: 'https://script.googleusercontent.com/macros/echo?user_content_key=fixture' });
  assert.deepEqual(await service(fixture).health(), {
    dataset: 'synthetic', headersValid: true, released: false, totalRows: 12, usableRows: 9, invalidRows: 1,
    duplicateSeatNumbers: 1, validPdfReferences: 2,
  });
  assert.equal(fixture.calls[0].init.method, 'POST');
  assert.equal(fixture.calls[0].init.redirect, 'manual');
  assert.equal(fixture.calls[1].init.method, 'GET');
  assert.equal(fixture.calls[1].init.body, undefined);
  assert.equal(fixture.calls[1].init.headers, undefined);
  assert.strictEqual(fixture.calls[0].init.signal, fixture.calls[1].init.signal);
});

test('missing configuration, missing or ambiguous headers, and unknown datasets fail safely', async () => {
  const fixture = scriptFixture();
  const [headers, ...records] = fixture.rows;
  await assert.rejects(service(scriptFixture({ rows: [headers.slice(0, 6), ...records] })).health(), code('INVALID_HEADERS'));
  await assert.rejects(service(scriptFixture({ rows: [[...headers, '  seat TEXT  '], ...records] })).health(), code('INVALID_HEADERS'));
  await assert.rejects(service(scriptFixture({ properties: { MAHAVIRAA_SHEET_TAB: '' } })).health(), code('CONFIGURATION'));
  await assert.rejects(service(scriptFixture({ properties: { MAHAVIRAA_DATASET: 'other' } })).health(), code('DATASET_MISMATCH'));
});

test('normalizes names, limits results, derives dependent options, and withholds indistinguishable matches', async () => {
  const live = service(scriptFixture());
  const result = await live.search(query('  tArA   FIXTURE  '), context);
  assert.deepEqual(result.matches.map(match => [match.currentStandard, match.admissionStandard, match.medium]), [
    ['8', '9', 'English'], ['9', '10', 'Gujarati'],
  ]);
  assert.deepEqual(Object.keys(result.matches[0]).sort(), ['admissionStandard', 'currentStandard', 'kind', 'medium', 'name', 'stream', 'studentRef']);
  assert.match(result.matches[0].studentRef, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(result), /00020|REMOVE_FROM_RESPONSES|OFFLINE_TEST_ID/);
  assert.deepEqual(await live.options({ admissionStandard: '11', medium: 'Gujarati', stream: 'Commerce' }, context), {
    standards: ['9', '10', '11'], mediums: ['English', 'Gujarati'], streams: ['Commerce', 'Science'],
    boards: ['GSEB'], centres: ['Fixture Centre B'],
  });
  const science = await live.search(query('Samir', { admissionStandard: '11', stream: 'Science' }), context);
  assert.equal(science.matches.length, 1);
  assert.equal(science.matches[0].stream, 'Science');
  const ambiguous = await live.search(query('Riya', { admissionStandard: '11', stream: 'Commerce' }), context);
  assert.equal(ambiguous.matches[0].kind, 'ambiguous');
  assert.equal(ambiguous.matches[0].count, 2);
  assert.equal(ambiguous.matches[0].studentRef, undefined);
  assert.deepEqual(await live.search(query('Fixture'), context), { matches: [], truncated: true });
  assert.deepEqual(await live.search(query('Duplicate'), context), { matches: [], truncated: false });
  await assert.rejects(live.search(query(' '), context), code('INVALID_INPUT'));
  await assert.rejects(live.search(query('Samir', { admissionStandard: '10', stream: 'Science' }), context), code('INVALID_INPUT'));
});

test('admission-standard datasets map back to the correct current standard', async () => {
  const base = scriptFixture();
  const rows = base.rows.map((row, index) => index === 0 ? row : row.map((value, column) => column === 1
    ? ({ VIII: 'NINE', IX: 'TEN', X: 'ELEVEN' }[value]) : value));
  const values = JSON.parse(base.store.MAHAVIRAA_VALUE_MAP);
  values.standard = { NINE: '9', TEN: '10', ELEVEN: '11' };
  const live = service(scriptFixture({ rows, properties: { MAHAVIRAA_STANDARD_KIND: 'admission', MAHAVIRAA_VALUE_MAP: JSON.stringify(values) } }));
  const { matches } = await live.search(query('Tara'), context);
  assert.equal(matches[0].admissionStandard, '9');
  assert.equal(matches[0].currentStandard, '8');
});

test('requires session, rate limit, authorization and selected registration before live student requests', async () => {
  const fixture = scriptFixture();
  const ref = '0'.repeat(64);
  await assert.rejects(service(fixture, { policy: undefined }).search(query('Tara'), context), code('VERIFICATION_REQUIRED'));
  await assert.rejects(service(fixture).options({}, null), code('VERIFICATION_REQUIRED'));
  await assert.rejects(service(fixture, { policy: { ...policy, rateLimit: () => false } }).search(query('Tara'), context), code('TOO_MANY_REQUESTS'));
  await assert.rejects(service(fixture, { policy: { ...policy, authorize: () => false } }).search(query('Tara'), context), code('ACCESS_DENIED'));
  await assert.rejects(service(fixture).ticket(ref, context), code('ACCESS_DENIED'));
  await assert.rejects(service(fixture).student(ref, context), code('ACCESS_DENIED'));
  assert.equal(fixture.calls.length, 0);
  await assert.rejects(service(fixture).student(ref, { ...context, selected: ref }), code('TICKET_UNAVAILABLE'));
});

test('returns leading zeros and keeps generated, unreleased, missing and invalid documents distinct', async () => {
  const configured = { ...liveEnv, MAHAVIRAA_LIVE_PDF_RELEASE: 'true' };
  const fixture = scriptFixture({ properties: { MAHAVIRAA_RELEASE_ENABLED: 'true' } });
  const live = service(fixture, { env: configured });
  const { matches } = await live.search(query('Tara'), context);
  const ref = matches[0].studentRef;
  const selected = { ...context, selected: ref };
  const student = await live.student(ref, selected);
  assert.equal(student.name, 'Tara Fixture');
  assert.equal(student.seat, undefined);

  const noServerRelease = await service(fixture).ticket(ref, selected);
  const noPolicyRelease = await service(fixture, { env: configured, policy: { ...policy, approveDownload: () => false } }).ticket(ref, selected);
  const noScriptRelease = await service(scriptFixture(), { env: configured }).ticket(ref, selected);
  for (const ticket of [noServerRelease, noPolicyRelease, noScriptRelease]) {
    assert.deepEqual(ticket.document, { status: 'not-released' });
    assert.equal(ticket.generation, 'generated');
  }
  const ticket = await live.ticket(ref, selected);
  assert.strictEqual(ticket.seat, '000201');
  const url = new URL(ticket.document.downloadUrl);
  assert.equal(url.origin, 'https://drive.google.com');
  assert.equal(url.searchParams.get('resourcekey'), '0-Offline_Key');
  for (const match of [matches[1], (await live.search(query('Samir', { admissionStandard: '11', stream: 'Science' }), context)).matches[0]]) {
    const item = await live.ticket(match.studentRef, { ...context, selected: match.studentRef });
    assert.deepEqual(item.document, { status: 'pdf-unavailable' });
    assert.equal(item.generation, 'generated');
  }
  const commerce = (await live.search(query('Samir', { admissionStandard: '11', stream: 'Commerce' }), context)).matches[0].studentRef;
  const pendingWithLink = await live.ticket(commerce, { ...context, selected: commerce });
  assert.equal(pendingWithLink.generation, 'pending');
  assert.equal(pendingWithLink.document.status, 'available');
});

test('Drive parser accepts known forms and rejects malformed or unsafe sheet cells', async () => {
  const base = scriptFixture();
  const links = [
    ['https://drive.google.com/uc?export=download&id=OFFLINE_TEST_ID_valid&resourcekey=0-key', true],
    ['https://drive.google.com/file/d/OFFLINE_TEST_ID_valid/preview', true],
    ['https://drive.google.com/open?id=OFFLINE_TEST_ID_valid&id=OFFLINE_TEST_ID_other', false],
    ['https://drive.google.com/open?id=OFFLINE_TEST_ID_valid&resourcekey=%ZZ', false],
    ['https://drive.google.com@example.invalid/file/d/OFFLINE_TEST_ID_valid/view', false],
    ['https://drive.google.com/folders/OFFLINE_TEST_ID_valid', false],
    ['http://drive.google.com/file/d/OFFLINE_TEST_ID_valid/view', false],
    ['https://drive.google.com/file/d/OFFLINE_TEST_ID_valid/view?id=OFFLINE_TEST_ID_other', false],
  ];
  for (const [link, allowed] of links) {
    const row = base.rows[1].slice();
    row[9] = link;
    const health = await service(scriptFixture({ rows: [base.rows[0], row] })).health();
    assert.equal(health.validPdfReferences, Number(allowed), link);
  }
});

test('transport errors, invalid responses, unapproved redirects, timeouts and lock failures are controlled', async () => {
  const fixture = scriptFixture({ redirect: 'https://example.invalid/capture' });
  await assert.rejects(service(fixture).health(), code('UNAVAILABLE'));
  assert.equal(fixture.calls.length, 1);
  await assert.rejects(service(scriptFixture({ sheetFailure: true })).health(), code('UNAVAILABLE'));
  await assert.rejects(service(scriptFixture({ locked: true })).health(), code('UNAVAILABLE'));
  await assert.rejects(service(fixture, { transport: async () => new Response('<html>login</html>') }).health(), code('UNAVAILABLE'));
  await assert.rejects(service(fixture, { transport: async () => { throw new Error('Internal transport details'); } }).health(), code('UNAVAILABLE'));
  await assert.rejects(service(fixture, { timeoutMs: 10, transport: (_url, { signal }) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(Response.error()), 1000);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  }) }).health(), code('UPSTREAM_TIMEOUT'));
});

test('a full replay ledger rejects new work without evicting unexpired requests', () => {
  const fixture = scriptFixture();
  const signed = index => JSON.stringify(signedRequest(secret, 'synthetic', 'health', {}, {
    timestamp: fixture.clock, nonce: index.toString(16).padStart(32, '0'),
  }));
  for (let index = 0; index < 128; index++) assert.equal(fixture.post(signed(index)).ok, true);
  assert.equal(fixture.post(signed(128)).error, 'TOO_MANY_REQUESTS');
  assert.equal(fixture.post(signed(0)).error, 'REPLAYED');
  assert.equal(fixture.reads.length, 128);
});

test('a public request cannot enter live mode or use mock in production', async () => {
  for (const env of [liveEnv, { ...liveEnv, MAHAVIRAA_APPS_SCRIPT_URL: '' }, { ...liveEnv, MAHAVIRAA_HALL_TICKET_MODE: 'off' },
    { ...liveEnv, NODE_ENV: 'production', MAHAVIRAA_HALL_TICKET_MODE: 'mock' }]) {
    const handle = createDemoHallTicketHandler({ env });
    for (const operation of ['verify', 'search', 'ticket', 'health']) {
      const reply = await handle(new Request('http://localhost/api/hall-ticket', { method: 'POST', body: JSON.stringify({ operation }) }));
      assert.equal(reply.status, 503);
      assert.deepEqual(await reply.json(), { code: 'UNAVAILABLE' });
    }
  }
});
