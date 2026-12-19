import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resultFromFields } from '../lib/results/domain.mjs';
import { displayRank, displayScholarship, formatStandard, resultTitle } from '../lib/results/display.mjs';
import { signedRequest } from '../lib/server/hall-ticket-live.mjs';
import { createResultsService } from '../lib/server/results-live.mjs';
import { fictionalRow, fictionalRows, mapping, resultEnv, resultsScriptFixture, secret } from './fixtures/results.mjs';

const student = { name: 'Fictional Student', admissionStandard: '9', seat: '000001' };
const fields = (marks, scholarship = '', rank = '') => ({ marks, scholarship, rank });
for (const [value, status] of [['0', 'declared'], ['100', 'declared'], ['99.5', 'declared'], [' AB ', 'absent'],
  ['ab', 'absent'], ['', 'pending'], ['  ', 'pending'], ['101', 'office-review'], ['-1', 'office-review'],
  ['NaN', 'office-review'], ['1e2', 'office-review'], ['100.0000000000000000001', 'office-review'], ['ABSENT', 'office-review']]) {
  test(`marks ${JSON.stringify(value)} maps to ${status} without exposing unrelated scores`, () => {
    const result = resultFromFields(student, fields(value, '25%', '4'));
    assert.equal(result.status, status);
    if (status !== 'declared') assert.deepEqual(Object.keys(result).sort(), ['admissionStandard', 'name', 'seat', 'status']);
    else assert.equal(result.maximum, 100);
  });
}
test('scholarship and rank use office values, preserve zero and format pending fields', () => {
  for (const value of ['25', '25%', ' 025.500 % ']) {
    assert.equal(resultFromFields(student, fields('0', value)).scholarship, value.includes('500') ? '25.5%' : '25%');
  }
  const zero = resultFromFields(student, fields('0', '0%', '0002'));
  assert.equal(zero.marks, 0); assert.equal(zero.scholarship, '0%'); assert.equal(zero.rank, 2);
  for (const value of ['', 'To Be Dec', 'To Be Declared', '101%', '-1', 'NaN']) {
    assert.equal(resultFromFields(student, fields('50', value)).scholarship, null);
  }
  for (const value of ['', 'To Be Declared', '0', '-1', '2.5', '9007199254740992']) {
    assert.equal(resultFromFields(student, fields('50', '', value)).rank, null);
  }
  assert.equal(displayScholarship(null), 'To Be Declared'); assert.equal(displayRank(null), 'To Be Declared');
  assert.equal(formatStandard('Std. 9'), '9');
  assert.equal(resultTitle(zero, 'provisional'), 'Result'); assert.equal(resultTitle(zero, 'final'), 'Result');
});
test('signed read-only mapping uses configured T/V/X rather than proposed P/Q/R', async () => {
  const fixture = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: 'final' } });
  const service = createResultsService({ env: { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final' }, transport: fixture.transport });
  const found = await service.search({ seat: '000101' });
  assert.equal(found.matches[0].seat, '000101'); assert.equal(found.matches[0].admissionStandard, '9');
  assert.deepEqual(Object.keys(found.matches[0]).sort(), ['admissionStandard', 'medium', 'name', 'seat', 'studentRef']);
  assert.ok(!fixture.reads.some(read => /!T2:T|!V2:V|!X2:X/.test(read.range)));
  const result = await service.result(found.matches[0].studentRef);
  assert.equal(result.marks, 80); assert.equal(result.scholarship, '25%'); assert.equal(result.rank, 2);
  assert.ok(fixture.reads.some(read => read.range.endsWith('!T2:T2')));
  assert.ok(fixture.reads.every(read => !/!P|!Q|!R/.test(read.range)));
});
test('header approval rejects missing, moved, duplicated and changed headers', () => {
  for (const mutate of [rows => { rows[0][19] = ''; }, rows => { rows[0][19] = 'wrong'; },
    rows => { rows[0][20] = rows[0][19]; rows[0][19] = ''; }, rows => { rows[0][20] = rows[0][19]; }]) {
    const rows = fictionalRows(); mutate(rows);
    const fixture = resultsScriptFixture({ rows });
    const reply = fixture.post(JSON.stringify(signedRequest(secret, 'synthetic', 'health', {})));
    assert.equal(reply.error, 'INVALID_HEADERS');
    assert.equal(fixture.reads.length, 1);
  }
});
test('incomplete, overlapping or unapproved mapping fails closed', () => {
  for (const mutate of [map => { delete map.Rank; }, map => { map.Marks.column = 'I'; },
    map => { map.Marks.header = 'SeatNo'; }, map => { map.Marks = 'Fixture Marks'; }]) {
    const headerMap = structuredClone(mapping.headerMap); mutate(headerMap);
    const fixture = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_HEADER_MAP: JSON.stringify(headerMap) } });
    assert.equal(fixture.post(JSON.stringify(signedRequest(secret, 'synthetic', 'health', {}))).error, 'CONFIGURATION');
    assert.equal(fixture.reads.length, 0);
  }
});
test('health is header-only; signatures, dataset, timestamps and replay are enforced', () => {
  const fixture = resultsScriptFixture();
  const request = signedRequest(secret, 'synthetic', 'health', {});
  const post = input => fixture.post(JSON.stringify(input));
  assert.deepEqual(post(request), { ok: true, dataset: 'synthetic', data: { headersValid: true } });
  assert.equal(post(request).error, 'REPLAYED');
  assert.equal(post(signedRequest(secret, 'mahaviraa', 'health', {})).error, 'DATASET_MISMATCH');
  assert.equal(post(signedRequest('aa'.repeat(32), 'synthetic', 'health', {})).error, 'UNAUTHORIZED');
  assert.equal(post(signedRequest(secret, 'synthetic', 'health', {}, { timestamp: fixture.clock - 90000 })).error, 'UNAUTHORIZED');
  assert.equal(fixture.reads.length, 1); assert.ok(fixture.reads[0].range.endsWith('A1:ZZ1'));
});
test('duplicate seats, even on invalid records, cannot be selected', async () => {
  const fixture = resultsScriptFixture();
  fixture.rows.push(fictionalRow({ name: '', seat: '000101' }));
  const service = createResultsService({ env: resultEnv, transport: fixture.transport });
  assert.deepEqual(await service.search({ seat: '000101' }), { matches: [], truncated: false });
});
test('ranked name search is bounded, deterministic and supports filters and Gujarati', async () => {
  const fixture = resultsScriptFixture();
  for (let index = 0; index < 15; index++) fixture.rows.push(fictionalRow({ name: `Fictional Raj Patel ${index}`, seat: `00R${index}` }));
  fixture.rows.push(fictionalRow({ name: 'Patel Raj', seat: '000900', standard: 'IX', medium: 'GUJ' }));
  const service = createResultsService({ env: resultEnv, transport: fixture.transport });
  const result = await service.search({ name: 'Raj Patel' });
  assert.equal(result.matches.length, 10); assert.equal(result.truncated, true);
  assert.equal((await service.search({ name: 'Raj Patel', admissionStandard: '10', medium: 'Gujarati' })).matches[0].seat, '000900');
  assert.equal((await service.search({ name: 'કિરણ' })).matches[0].seat, '000103');
});
test('optional medium and direct admission-standard mappings work', async () => {
  const headerMap = structuredClone(mapping.headerMap); delete headerMap.Medium;
  const rows = fictionalRows(); rows[1][2] = 'IX';
  const fixture = resultsScriptFixture({ rows, properties: { MAHAVIRAA_RESULTS_HEADER_MAP: JSON.stringify(headerMap),
    MAHAVIRAA_RESULTS_STANDARD_KIND: 'admission', MAHAVIRAA_RESULTS_VALUE_MAP: JSON.stringify({ standard: { IX: '9' } }) } });
  const result = await createResultsService({ env: resultEnv, transport: fixture.transport }).search({ seat: '000101' });
  assert.equal(result.matches[0].admissionStandard, '9'); assert.equal(result.matches[0].medium, undefined);
});

test('operator health works while both publication gates are off and reads headers only', async () => {
  const fixture = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: 'off' } });
  const service = createResultsService({ env: { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'off' }, transport: fixture.transport });
  assert.deepEqual(await service.health(), { dataset: 'synthetic', headersValid: true });
  await assert.rejects(() => service.search({ seat: '000101' }), error => error.code === 'UNPUBLISHED');
  assert.equal(fixture.reads.length, 1);
  assert.equal(fixture.calls.length, 1);
});
test('malformed search never reads the sheet and oversized datasets fail closed', async () => {
  const fixture = resultsScriptFixture();
  const service = createResultsService({ env: resultEnv, transport: fixture.transport });
  for (const criteria of [{}, { name: 'Mi' }, { seat: '*' }, { name: 'Mira', seat: '000101' },
    { seat: '000101', admissionStandard: '9' }, { name: 'Mira', extra: true }]) {
    await assert.rejects(() => service.search(criteria), error => error.code === 'INVALID_INPUT');
  }
  assert.equal(fixture.calls.length, 0);
  fixture.rows.push(...Array.from({ length: 5001 }, (_, index) => fictionalRow({ seat: `00F${index}` })));
  await assert.rejects(() => service.search({ name: 'Mira' }), error => error.code === 'UNAVAILABLE');
});
test('new Results nonce ledger and lock failures fail closed without touching Hall Ticket state', () => {
  const locked = resultsScriptFixture({ locked: true });
  assert.equal(locked.post(JSON.stringify(signedRequest(secret, 'synthetic', 'health', {}))).error, 'UNAVAILABLE');
  assert.equal(locked.reads.length, 0);
  const fixture = resultsScriptFixture();
  const ledger = Array.from({ length: 128 }, (_, index) => [index.toString(16).padStart(32, '0'), fixture.clock + 90000]);
  fixture.store.MAHAVIRAA_RESULTS_REQUEST_NONCES = JSON.stringify(ledger);
  fixture.store.MAHAVIRAA_REQUEST_NONCES = 'untouched-hall-ticket-state';
  assert.equal(fixture.post(JSON.stringify(signedRequest(secret, 'synthetic', 'health', {}))).error, 'TOO_MANY_REQUESTS');
  assert.equal(fixture.store.MAHAVIRAA_REQUEST_NONCES, 'untouched-hall-ticket-state');
  assert.equal(fixture.reads.length, 0);
});

test('confirmed Mahaviraa mapping pins B/C/D/I/P/Q/R and the exact tab and headers', async () => {
  const approved = JSON.parse(readFileSync(new URL('../integrations/google-apps-script-results/mahaviraa-mapping.json', import.meta.url), 'utf8'));
  const index = column => column.charCodeAt(0) - 65;
  const rows = fictionalRows().map((source, position) => {
    const row = Array(24).fill('');
    for (const [field, target] of Object.entries(approved.headerMap)) {
      const sourceColumn = mapping.headerMap[field].column;
      row[index(target.column)] = position ? source[index(sourceColumn)] : target.header;
    }
    return row;
  });
  const properties = { MAHAVIRAA_RESULTS_DATASET: 'mahaviraa', MAHAVIRAA_RESULTS_SHEET_TAB: approved.sheetTab,
    MAHAVIRAA_RESULTS_HEADER_MAP: JSON.stringify(approved.headerMap), MAHAVIRAA_RESULTS_PUBLICATION: 'final' };
  const fixture = resultsScriptFixture({ rows, properties });
  const service = createResultsService({ env: { ...resultEnv, MAHAVIRAA_RESULTS_DATASET: 'mahaviraa', MAHAVIRAA_RESULTS_PUBLICATION: 'final' }, transport: fixture.transport });
  const found = await service.search({ seat: '000101' });
  const result = await service.result(found.matches[0].studentRef);
  assert.equal(result.marks, 80); assert.equal(result.scholarship, '25%'); assert.equal(result.rank, 2);
  for (const mutate of [config => { config.MAHAVIRAA_RESULTS_SHEET_TAB += ' '; }, config => {
    const bad = structuredClone(approved.headerMap); bad.Marks.column = 'T'; config.MAHAVIRAA_RESULTS_HEADER_MAP = JSON.stringify(bad);
  }]) {
    const bad = { ...properties }; mutate(bad);
    const rejected = resultsScriptFixture({ rows, properties: bad });
    assert.equal(rejected.post(JSON.stringify(signedRequest(secret, 'mahaviraa', 'health', {}))).error, 'CONFIGURATION');
    assert.equal(rejected.reads.length, 0);
  }
});
test('provisional withholds scholarship/rank at both boundaries; subsequent final lookups read sheet corrections', async () => {
  const fixture = resultsScriptFixture();
  let env = { ...resultEnv };
  let service = createResultsService({ env, transport: fixture.transport });
  const found = await service.search({ seat: '000101' });
  const provisional = await service.result(found.matches[0].studentRef);
  assert.equal(provisional.scholarship, null); assert.equal(provisional.rank, null);
  assert.ok(!fixture.reads.some(read => /!V\d|!X\d/.test(read.range)));
  fixture.store.MAHAVIRAA_RESULTS_PUBLICATION = 'final';
  env = { ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'final' };
  service = createResultsService({ env, transport: fixture.transport });
  for (const [scholarship, expected] of [['25', '25%'], ['25%', '25%'], ['25.5', '25.5%'], ['', null]]) {
    fixture.rows[1][19] = '91'; fixture.rows[1][21] = scholarship; fixture.rows[1][23] = '7';
    const result = await service.result(found.matches[0].studentRef);
    assert.equal(result.marks, 91); assert.equal(result.scholarship, expected); assert.equal(result.rank, 7);
  }
  assert.equal(resultFromFields(student, fields('80', '70%', '1'), 'provisional').scholarship, null);
  assert.equal(resultFromFields(student, fields('80', '70%', '1'), 'provisional').rank, null);
});
