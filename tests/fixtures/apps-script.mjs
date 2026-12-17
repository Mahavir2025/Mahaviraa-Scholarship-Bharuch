import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import assert from 'node:assert/strict';

const root = new URL('../../integrations/google-apps-script/', import.meta.url);
const source = ['Code.gs', 'Students.gs'].map(file => readFileSync(new URL(file, root), 'utf8')).join('\n');
const mapping = JSON.parse(readFileSync(new URL('fixtures/field-mapping.json', root), 'utf8'));
const matrix = readFileSync(new URL('fixtures/students.csv', root), 'utf8').trimEnd().split(/\r?\n/).map(row => row.split(','));

export const secret = 'a1'.repeat(32);
export const liveEnv = {
  NODE_ENV: 'development', MAHAVIRAA_HALL_TICKET_MODE: 'live', MAHAVIRAA_DEMO: 'true',
  MAHAVIRAA_LIVE_DATASET: 'synthetic', MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET: secret,
  MAHAVIRAA_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/fixture-only/exec',
};

export function rankedRows() {
  const prefixCases = ['Suraj Patelia', 'Rajan Patelia', 'Raj Patel', 'Patel Raj', 'Raj', 'Patel', 'Asha Raj Patel'];
  const names = [...prefixCases, ...Array.from({ length: 11 }, (_, index) => `Raj Patel Fictional ${index + 1}`)];
  return [matrix[0], ...names.map((name, index) => {
    const row = [...matrix[1]];
    row[1] = name;
    row[2] = index === 3 ? 'IX' : 'VIII';
    row[3] = index === 3 ? 'GUJ' : 'ENG';
    row[8] = String(400 + index).padStart(6, '0');
    return row;
  })];
}

export function scriptFixture({ properties, rows = matrix.map(row => [...row]), redirect, sheetFailure = false, locked = false, now } = {}) {
  const clock = Date.now();
  const calls = [];
  const reads = [];
  const store = {
    MAHAVIRAA_DATASET: 'synthetic', MAHAVIRAA_SIGNING_SECRET: secret,
    MAHAVIRAA_SPREADSHEET_ID: 'offline-fixture-sheet', MAHAVIRAA_SHEET_TAB: "Fixture's Tab",
    MAHAVIRAA_HEADER_MAP: JSON.stringify(mapping.headerMap), MAHAVIRAA_VALUE_MAP: JSON.stringify(mapping.valueMap),
    MAHAVIRAA_STANDARD_KIND: mapping.standardKind, ...properties,
  };

  const sandbox = createContext({
    Date: class extends Date { static now() { return now ? now() : clock; } },
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => ({ ...store }), getProperty: key => store[key], setProperty: (key, value) => { store[key] = value; },
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !locked, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => ({ text }) }) },
    Utilities: { Charset: { UTF_8: 'UTF-8' }, computeHmacSha256Signature: (payload, key) =>
      [...createHmac('sha256', key).update(payload, 'utf8').digest()].map(byte => byte > 127 ? byte - 256 : byte) },
    Sheets: { Spreadsheets: { Values: { get(id, range, options) {
      reads.push({ id, range });
      assert.equal(id, 'offline-fixture-sheet');
      assert.equal(range, "'Fixture''s Tab'!A:M");
      assert.equal(options.valueRenderOption, 'FORMATTED_VALUE');
      assert.equal(options.majorDimension, 'ROWS');
      if (sheetFailure) throw new Error('Internal spreadsheet details must never travel');
      return { values: rows };
    } } } },
  });
  runInContext(source, sandbox);
  const post = body => JSON.parse(sandbox.doPost({ postData: { contents: body } }).text);

  let stored;
  async function transport(url, init) {
    calls.push({ url: url.toString(), init });
    if (init.method === 'GET') return Response.json(stored);
    stored = post(init.body);
    if (redirect) return new Response(null, { status: 302, headers: { Location: redirect } });
    return Response.json(stored);
  }
  return { calls, reads, clock, post, rows, store, transport };
}
