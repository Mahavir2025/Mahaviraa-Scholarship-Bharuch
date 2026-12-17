import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { createServer, get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalHallTicketPortal } from '../lib/server/hall-ticket-portal.mjs';
import { acceptanceOrigin, approvedRecordReferences, localAcceptanceConfig } from '../lib/server/hall-ticket-local-policy.mjs';
import { openAcceptanceStore } from '../lib/server/hall-ticket-local-store.mjs';
import { acceptanceHandler, startHallTicketAcceptance } from '../scripts/hall-ticket-acceptance.mjs';
import { liveEnv, scriptFixture, secret } from './fixtures/apps-script.mjs';

const pass = 'd4'.repeat(32);
const credentials = 'Basic ' + Buffer.from('operator:' + pass).toString('base64');
const allowlist = approvedRecordReferences([
  { name: ' Tara Fixture ', seat: '000201' },
  { name: 'SAMIR FIXTURE', seat: '00a204' },
], secret);
const env = {
  ...liveEnv, MAHAVIRAA_DEMO: 'false', MAHAVIRAA_LIVE_DATASET: 'mahaviraa', MAHAVIRAA_LIVE_PDF_RELEASE: 'false',
  MAHAVIRAA_LOCAL_OPERATOR_SECRET: pass, MAHAVIRAA_LOCAL_APPROVED_REFS: allowlist.join(','),
};

function fixture(properties) {
  return scriptFixture({ properties: { MAHAVIRAA_DATASET: 'mahaviraa', ...properties } });
}

async function call(portal, body, { cookie, ref, authorization = credentials, origin = acceptanceOrigin } = {}) {
  const response = await portal.handle(new Request(acceptanceOrigin + '/api/hall-ticket', {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', origin, authorization, ...(cookie && { cookie }) },
  }), ref);
  return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], data: await response.json() };
}

test('local acceptance requires explicit opt-ins and cannot start as production', async t => {
  const store = openAcceptanceStore(':memory:');
  t.after(() => store.close());
  const sheet = fixture();
  for (const override of [
    { NODE_ENV: 'production' }, { NODE_ENV: undefined }, { MAHAVIRAA_DEMO: 'true' }, { MAHAVIRAA_LIVE_PDF_RELEASE: 'true' },
    { MAHAVIRAA_LIVE_PDF_RELEASE: undefined }, { MAHAVIRAA_LOCAL_OPERATOR_SECRET: secret }, { MAHAVIRAA_LOCAL_OPERATOR_SECRET: '' },
    { MAHAVIRAA_LOCAL_APPROVED_REFS: '' }, { MAHAVIRAA_LOCAL_APPROVED_REFS: allowlist[0] + ',' + allowlist[0] },
  ]) assert.equal(createLocalHallTicketPortal({ env: { ...env, ...override }, store, transport: sheet.transport }), null);
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    await assert.rejects(startHallTicketAcceptance({ env, transport: sheet.transport }), /only start in development/);
  } finally {
    if (before === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = before;
  }
  assert.equal(sheet.calls.length, 0);
});

test('loopback acceptance checks operator authentication, verification and the record allowlist on every operation', async t => {
  const store = openAcceptanceStore(':memory:');
  t.after(() => store.close());
  const sheet = fixture({ MAHAVIRAA_RELEASE_ENABLED: 'true' });
  const portal = createLocalHallTicketPortal({ env, store, transport: sheet.transport });
  assert.deepEqual((await call(portal, { operation: 'verify' }, { authorization: '' })).data, { code: 'ACCESS_DENIED' });
  assert.deepEqual((await call(portal, { operation: 'verify' }, { origin: 'http://example.invalid' })).data, { code: 'ACCESS_DENIED' });
  assert.deepEqual((await call(portal, { operation: 'verify', token: 'fixture-captcha' })).data, { code: 'INVALID_INPUT' });
  assert.deepEqual((await call(portal, { operation: 'search', seat: '000201' })).data, { code: 'VERIFICATION_REQUIRED' });

  const verified = await call(portal, { operation: 'verify' });
  const session = { cookie: verified.cookie };
  assert.deepEqual(verified.data, { verified: true });
  assert.match(verified.cookie, /^__Host-mahaviraa-hall-ticket=/);
  assert.equal(sheet.calls.length, 0);
  assert.deepEqual((await call(portal, { operation: 'search', name: 'Tara' }, { ...session, authorization: 'Basic invalid' })).data, { code: 'ACCESS_DENIED' });
  for (const [criteria, seats] of [
    [{ name: ' tArA   FiX ' }, ['000201']],
    [{ seat: ' 00A204 ' }, ['00A204']],
    [{ name: 'samir', seat: '00a204' }, ['00A204']],
    [{ name: 'tara', seat: '00a204' }, []],
    [{ seat: '000202' }, []],
    [{ seat: 'dup008' }, []],
  ]) {
    const search = await call(portal, { operation: 'search', ...criteria }, session);
    assert.equal(search.status, 200);
    assert.deepEqual(search.data.matches.map(match => match.seat), seats);
    assert.doesNotMatch(JSON.stringify(search.data), /studentRef|PRIVATE_|OFFLINE_|drive\.google/);
  }

  const search = await call(portal, { operation: 'search', seat: '00A204' }, session);
  const { ref } = search.data.matches[0];
  const preview = await call(portal, { operation: 'ticket', ref }, session);
  assert.equal(preview.status, 200);
  assert.equal(preview.data.ticket.admissionStandard, '11');
  assert.equal(preview.data.ticket.medium, 'English');
  assert.equal(preview.data.ticket.classroom, 'Fixture Room B2');
  assert.equal(preview.data.ticket.venue, 'Fixture Venue B');
  assert.equal(preview.data.ticket.examDate, '2026-12-20');
  assert.deepEqual(preview.data.ticket.download, { status: 'not-released' });
  const callsBeforeDownload = sheet.calls.length;
  assert.deepEqual((await call(portal, {}, { ...session, ref })).data, { code: 'ACCESS_DENIED' });
  assert.equal(sheet.calls.length, callsBeforeDownload);
});

test('SQLite sessions, counters and claims survive reopening and enforce expiry and revisions', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'mahaviraa-acceptance-test-'));
  const file = join(folder, 'state.sqlite');
  let now = 1000;
  let store = openAcceptanceStore(file, () => now);
  t.after(async () => {
    store.close();
    await rm(file, { force: true });
    await rmdir(folder);
  });
  const state = { revision: 'first', expiresAt: 2000, matches: [], selected: null };
  assert.equal(await store.compareAndSet('key', null, state), true);
  assert.equal(await store.compareAndSet('key', null, state), false);
  assert.equal(await store.consume('rate', 1, 1), 0);
  assert.equal(await store.claim('nonce', 1), true);
  store.close();
  store = openAcceptanceStore(file, () => now);
  assert.deepEqual(await store.get('key'), state);
  assert.equal(await store.consume('rate', 1, 1), 1);
  assert.equal(await store.claim('nonce', 1), false);
  now = 2000;
  assert.equal(await store.get('key'), null);
  assert.equal(await store.consume('rate', 1, 1), 0);
  assert.equal(await store.claim('nonce', 1), true);
});

test('gateway rejects non-loopback peers, wrong hosts, forwarding and cross-site requests', async t => {
  const store = openAcceptanceStore(':memory:');
  const config = localAcceptanceConfig(env);
  let rendered = 0;
  const handler = acceptanceHandler({ config, store, portal: null, render: (_req, res) => {
    rendered++;
    res.writeHead(200).end();
  } });
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    store.close();
  });
  const address = 'http://127.0.0.1:' + server.address().port + '/hall-ticket-acceptance';
  const host = new URL(acceptanceOrigin).host;
  const headers = { host, authorization: credentials };
  const request = headers => new Promise((resolve, reject) => {
    get(address, { headers }, res => {
      res.resume();
      resolve(res);
    }).on('error', reject);
  });
  for (const extra of [
    { host: 'example.invalid' }, { forwarded: 'for=127.0.0.1' }, { 'x-forwarded-for': '127.0.0.1' },
    { origin: 'http://example.invalid' }, { 'sec-fetch-site': 'cross-site' },
  ]) assert.equal((await request({ ...headers, ...extra })).statusCode, 403);
  for (let index = 0; index < 8; index++) {
    const denied = await request({ host });
    assert.equal(denied.statusCode, 401);
    assert.match(denied.headers['www-authenticate'], /Basic/);
  }
  assert.equal((await request({ host })).statusCode, 429);
  assert.equal((await request(headers)).statusCode, 200);
  assert.equal(rendered, 1);

  let denied;
  await handler({ socket: { remoteAddress: '192.0.2.1' }, headers, url: '/hall-ticket-acceptance' }, {
    writeHead(status) { denied = status; return this; }, end() {},
  });
  assert.equal(denied, 403);
  assert.equal(rendered, 1);
});

test('startup checks upstream release before starting a listener', async () => {
  const sheet = fixture({ MAHAVIRAA_RELEASE_ENABLED: 'true' });
  await assert.rejects(startHallTicketAcceptance({ env, transport: sheet.transport }), /release gate must be closed/);
  assert.equal(sheet.calls.length, 1);
});
