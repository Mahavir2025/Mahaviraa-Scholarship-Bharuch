import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoHallTicketHandler } from '../lib/hall-ticket-demo-api.mjs';

const demoEnv = { NODE_ENV: 'development', MAHAVIRAA_DEMO: 'true' };

function portal(env = demoEnv, now = Date.now) {
  const handle = createDemoHallTicketHandler({ env, now });
  return async body => {
    const response = await handle(new Request('http://localhost/api/hall-ticket', {
      method: 'POST', body: JSON.stringify(body),
    }));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return { status: response.status, data: await response.json() };
  };
}

test('production and development without the flag reject every mock operation', async () => {
  for (const env of [{ NODE_ENV: 'production', MAHAVIRAA_DEMO: 'true' }, { NODE_ENV: 'development' }]) {
    const submit = portal(env);
    for (const operation of ['verify', 'search', 'ticket']) {
      assert.deepEqual(await submit({ operation }), { status: 503, data: { code: 'UNAVAILABLE' } });
    }
  }
});

test('verify, search, explicitly select, and preview a redacted demo ticket', async () => {
  const submit = portal();
  const query = { operation: 'search', name: '  mIrA  ' };
  assert.equal((await submit(query)).data.code, 'VERIFICATION_REQUIRED');
  const { data: { proof } } = await submit({ operation: 'verify' });
  const search = await submit({ ...query, proof });
  assert.equal(search.status, 200);
  assert.deepEqual(search.data.matches.map(match => match.name), ['Mira Shah', 'Mira Patel']);

  const [first, second] = search.data.matches;
  assert.deepEqual(Object.keys(first).sort(), ['admissionStandard', 'currentStandard', 'medium', 'name', 'ref', 'seat']);
  assert.equal((await submit({ operation: 'ticket', proof, ref: 'demo-1' })).status, 404);
  const result = await submit({ operation: 'ticket', proof, ref: first.ref });
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.ticket.download, { status: 'not-released' });
  assert.equal(result.data.ticket.seat, '000101');
  assert.equal(result.data.ticket.examDate, '2026-12-20');
  assert.equal(result.data.ticket.sample, true);
  const missingPdf = await submit({ operation: 'ticket', proof, ref: second.ref });
  assert.deepEqual(missingPdf.data.ticket.download, { status: 'pdf-unavailable' });
});

test('supports seat-only and combined search through selection and preview', async () => {
  const submit = portal();
  const { data: { proof } } = await submit({ operation: 'verify' });
  const search = fields => submit({ operation: 'search', proof, ...fields });
  const seatOnly = await search({ seat: '  00a103 ' });
  assert.deepEqual(seatOnly.data.matches.map(match => match.seat), ['00A103']);
  const combined = await search({ name: ' aArAv    DES ', seat: '00A103' });
  assert.equal(combined.data.matches.length, 1);
  const preview = await submit({ operation: 'ticket', proof, ref: combined.data.matches[0].ref });
  assert.equal(preview.data.ticket.admissionStandard, '11');
  assert.equal(preview.data.ticket.classroom, 'Room A3');
  assert.equal(preview.data.ticket.venue, 'Demo Venue A');
  assert.equal(preview.data.ticket.stream, undefined);
  assert.deepEqual((await search({ name: 'Mira', seat: '00A103' })).data.matches, []);
  assert.equal((await search({ name: 'Aarav Desai' })).data.matches.length, 3);
});

test('blank searches are rejected and broad demo searches stop at ten matches', async () => {
  const submit = portal();
  const { data: { proof } } = await submit({ operation: 'verify' });
  const query = { operation: 'search', proof };
  for (const fields of [{}, { name: '   ' }, { seat: '  ' }, { name: 'Mira', seat: '*' }, { name: 'Mir*' },
    { name: 'Mira', seat: 101 }, { name: 'mi', seat: '000101' }, { seat: '1'.repeat(65) }, { name: 'Mira', filters: {} }]) {
    assert.equal((await submit({ ...query, ...fields })).status, 400);
  }
  assert.deepEqual((await submit({ ...query, seat: 'dup001' })).data, { matches: [], truncated: false });
  const broad = (await submit({ ...query, name: 'Shah' })).data;
  assert.equal(broad.matches.length, 10);
  assert.equal(broad.truncated, true);
  assert.deepEqual((await submit({ ...query, name: 'No such student' })).data, { matches: [], truncated: false });
});

test('ticket references belong to the latest verified search and expire', async () => {
  let now = 0;
  const submit = portal(demoEnv, () => now);
  const { data: { proof } } = await submit({ operation: 'verify' });
  const query = { operation: 'search', name: 'Mira', proof };
  const first = await submit(query);
  const ref = first.data.matches[0].ref;
  const { data: { proof: other } } = await submit({ operation: 'verify' });
  assert.equal((await submit({ operation: 'ticket', proof: other, ref })).status, 404);
  const second = await submit(query);
  assert.equal((await submit({ operation: 'ticket', proof, ref })).status, 404);
  now = 5 * 60 * 1000;
  const expired = await submit({ operation: 'ticket', proof, ref: second.data.matches[0].ref });
  assert.deepEqual(expired, { status: 403, data: { code: 'VERIFICATION_EXPIRED' } });
});
