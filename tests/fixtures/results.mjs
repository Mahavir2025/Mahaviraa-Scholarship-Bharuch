import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import assert from 'node:assert/strict';
import { createResultsPortal } from '../../lib/server/results-portal.mjs';
import { createPublicGuards } from '../../lib/server/hall-ticket-public-security.mjs';

const root = new URL('../../integrations/google-apps-script-results/', import.meta.url);
const source = ['Code.gs', 'Students.gs'].map(file => readFileSync(new URL(file, root), 'utf8')).join('\n');
export const mapping = JSON.parse(readFileSync(new URL('fixtures/field-mapping.json', root), 'utf8'));
export const secret = 'b2'.repeat(32);
export const origin = 'https://results.example.invalid';
export const resultEnv = {
  NODE_ENV: 'test', MAHAVIRAA_RESULTS_PUBLICATION: 'provisional', MAHAVIRAA_RESULTS_DATASET: 'synthetic',
  MAHAVIRAA_RESULTS_ORIGIN: origin, MAHAVIRAA_RESULTS_SESSION_SECRET: 'c3'.repeat(32),
  MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET: secret,
  MAHAVIRAA_RESULTS_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/results-fixture-only/exec',
};
const indexOfColumn = column => [...column].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;
export function fictionalRow({ name = 'Fictional Mira Patel', seat = '000101', standard = 'VIII', medium = 'ENG',
  marks = '80', scholarship = '25%', rank = '2' } = {}) {
  const row = Array(24).fill('private-unselected-field');
  const data = { StudentName: name, AdmissionStandard: standard, SeatNo: seat, Medium: medium,
    Marks: marks, ScholarshipPercentage: scholarship, Rank: rank };
  for (const [key, item] of Object.entries(mapping.headerMap)) row[indexOfColumn(item.column)] = data[key];
  return row;
}
export function fictionalRows() {
  const header = Array(24).fill('');
  for (const item of Object.values(mapping.headerMap)) header[indexOfColumn(item.column)] = item.header;
  return [header, fictionalRow(), fictionalRow({ name: 'Fictional Mira Shah', seat: '000102', marks: ' AB ' }),
    fictionalRow({ name: 'Fictional કિરણ પટેલ', seat: '000103', marks: '' }),
    fictionalRow({ name: 'Fictional Review Student', seat: '000104', marks: '101' })];
}

export function resultsScriptFixture({ properties, rows = fictionalRows(), redirect, sheetFailure = false,
  locked = false, beforeRead, now } = {}) {
  const clock = Date.now();
  const calls = [], reads = [];
  const store = {
    MAHAVIRAA_RESULTS_DATASET: 'synthetic', MAHAVIRAA_RESULTS_SIGNING_SECRET: secret,
    MAHAVIRAA_RESULTS_PUBLICATION: 'provisional', MAHAVIRAA_RESULTS_SPREADSHEET_ID: 'offline-results-fixture',
    MAHAVIRAA_RESULTS_SHEET_TAB: "Fixture's Tab", MAHAVIRAA_RESULTS_HEADER_MAP: JSON.stringify(mapping.headerMap),
    MAHAVIRAA_RESULTS_STANDARD_KIND: mapping.standardKind, MAHAVIRAA_RESULTS_VALUE_MAP: JSON.stringify(mapping.valueMap), ...properties,
  };
  function record(id, range, options) {
    reads.push({ id, range, options });
    assert.equal(id, 'offline-results-fixture');
    assert.equal(options.majorDimension, 'ROWS');
    assert.equal(options.valueRenderOption, 'FORMATTED_VALUE');
    assert.ok(range.startsWith(`'${store.MAHAVIRAA_RESULTS_SHEET_TAB.replace(/'/g, "''")}'!`));
    if (sheetFailure) throw new Error('private-sheet-error');
    beforeRead?.({ range, rows, reads });
  }
  const sandbox = createContext({
    Date: class extends Date { static now() { return now ? now() : clock; } },
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => ({ ...store }),
      getProperty: key => store[key], setProperty: (key, value) => { store[key] = value; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !locked, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => ({ text }) }) },
    Utilities: { Charset: { UTF_8: 'UTF-8' }, computeHmacSha256Signature: (payload, key) =>
      [...createHmac('sha256', key).update(payload, 'utf8').digest()] },
    Sheets: { Spreadsheets: { Values: {
      get(id, range, options) { record(id, range, options); return { values: [rows[0]] }; },
      batchGet(id, options) {
        return { valueRanges: options.ranges.map(range => {
          record(id, range, options);
          const match = /!([A-Z]+)(\d+):([A-Z]+)(\d+)?$/.exec(range);
          assert.ok(match);
          const column = indexOfColumn(match[1]), start = Number(match[2]) - 1;
          const end = match[4] ? Number(match[4]) : rows.length;
          return { values: rows.slice(start, end).map(row => [row[column] ?? '']) };
        }) };
      },
    } } },
  });
  runInContext(source, sandbox);
  const post = body => JSON.parse(sandbox.doPost({ postData: { contents: body } }).text);
  let pending;
  const transport = async (url, init) => {
    calls.push({ url: url.toString(), init });
    if (init.method === 'GET') return Response.json(pending);
    pending = post(init.body);
    return redirect ? new Response(null, { status: 302, headers: { location: redirect } }) : Response.json(pending);
  };
  return { clock, calls, reads, rows, store, post, transport };
}

export function resultsPortalFixture({ env: overrides, upstream = resultsScriptFixture(), transport, artworkReader,
  publicationReader = async ({ env }) => ({ status: 'published', publication: env.MAHAVIRAA_RESULTS_PUBLICATION }) } = {}) {
  const env = { ...resultEnv, ...overrides };
  let time = upstream.clock;
  const portal = createResultsPortal({ env, now: () => time, transport: transport ?? upstream.transport, artworkReader, publicationReader,
    guards: createPublicGuards({ challenge: 45, search: 24, result: 30, reset: 20 }) });
  async function challenge({ requestOrigin = origin, headers = {}, url = origin + '/api/results/challenge' } = {}) {
    let answer;
    const response = await portal.challenge(new Request(url, { headers: { origin: requestOrigin, ...headers } }), value => {
      answer = value;
      return new Response('fictional-png-bytes', { headers: { 'content-type': 'image/png' } });
    });
    return { response, answer, token: response.headers.get('x-results-challenge') };
  }
  async function call(body, { cookie, headers = {}, requestOrigin = origin } = {}) {
    const response = await portal.handle(new Request(origin + '/api/results', { method: 'POST',
      headers: { origin: requestOrigin, 'content-type': 'application/json', ...(cookie && { cookie }), ...headers },
      body: JSON.stringify(body) }));
    return { response, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  async function search(criteria = { name: 'Mira' }) {
    const { token, answer } = await challenge();
    return call({ operation: 'search', ...criteria, captcha: { token, answer } });
  }
  return { env, upstream, portal, challenge, call, search, advance: value => { time += value; } };
}
