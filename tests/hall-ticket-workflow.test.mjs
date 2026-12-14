import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoHallTicketHandler } from '../lib/hall-ticket-demo-api.mjs';
import { emptyFilters } from '../lib/hall-ticket.mjs';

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
  const query = { operation: 'search', name: '  mIrA  ', filters: emptyFilters };
  assert.equal((await submit(query)).data.code, 'VERIFICATION_REQUIRED');
  const { data: { proof } } = await submit({ operation: 'verify' });
  const search = await submit({ ...query, proof });
  assert.equal(search.status, 200);
  assert.deepEqual(search.data.matches.map(match => match.name), ['Mira Shah', 'Mira Patel']);

  const [first, second] = search.data.matches;
  assert.deepEqual(Object.keys(first).sort(), ['admissionStandard', 'currentStandard', 'kind', 'medium', 'name', 'ref', 'stream']);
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

test('rejects invalid filters and applies conditional stream and medium correctly', async () => {
  const submit = portal();
  const { data: { proof } } = await submit({ operation: 'verify' });
  const query = { operation: 'search', name: ' AARAV    dEsAi ', proof };
  assert.equal((await submit({ ...query, filters: { ...emptyFilters, stream: 'Commerce' } })).status, 400);
  const science = await submit({ ...query, filters: { admissionStandard: '11', medium: 'Gujarati', stream: 'Science' } });
  assert.equal(science.data.matches[0].kind, 'selectable');
  assert.equal(science.data.matches[0].stream, 'Science');
  const commerce = await submit({ ...query, filters: { admissionStandard: '11', medium: 'Gujarati', stream: 'Commerce' } });
  assert.equal(commerce.data.matches[0].kind, 'ambiguous');
  assert.equal(commerce.data.matches[0].count, 2);
  assert.equal(commerce.data.matches[0].ref, undefined);
  const english = await submit({ ...query, filters: { admissionStandard: '11', medium: 'English', stream: 'Science' } });
  assert.deepEqual(english.data.matches, []);
});

test('blank searches are rejected and broad searches disclose no part of the dataset', async () => {
  const submit = portal();
  const { data: { proof } } = await submit({ operation: 'verify' });
  const query = { operation: 'search', filters: emptyFilters, proof };
  assert.equal((await submit({ ...query, name: '   ' })).status, 400);
  assert.deepEqual((await submit({ ...query, name: 'Shah' })).data, { matches: [], truncated: true });
  assert.deepEqual((await submit({ ...query, name: 'No such student' })).data, { matches: [], truncated: false });
});

test('ticket references belong to the latest verified search and expire', async () => {
  let now = 0;
  const submit = portal(demoEnv, () => now);
  const { data: { proof } } = await submit({ operation: 'verify' });
  const query = { operation: 'search', name: 'Mira', filters: emptyFilters, proof };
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
