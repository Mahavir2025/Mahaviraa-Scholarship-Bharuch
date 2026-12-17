import test from 'node:test';
import assert from 'node:assert/strict';
import { searchDemo, demoTicket, demoEnabled } from '../lib/demo.mjs';

test('searches case-insensitively, returns limited fields', () => {
  const { matches } = searchDemo({ name: ' MIRA ' });
  assert.equal(matches.length, 2);
  assert.equal(matches[0].student.seat, '000101');
  assert.deepEqual(Object.keys(matches[0].student).sort(), ['admissionStandard', 'currentStandard', 'medium', 'name', 'seat']);
});

test('matches a full alphanumeric seat and excludes duplicate seats', () => {
  const { matches } = searchDemo({ seat: ' 00a103 ' });
  assert.equal(matches[0].student.admissionStandard, '11');
  assert.equal(matches[0].student.seat, '00A103');
  assert.deepEqual(searchDemo({ seat: 'dup001' }).matches, []);
  assert.equal(demoTicket('demo-14'), null);
});

test('invalid or short queries yield no records', () => {
  for (const query of [' ', 'mi', 'x'.repeat(101)]) assert.deepEqual(searchDemo({ name: query }).matches, []);
});

test('ticket preserves leading zeros and unknown IDs return null', () => {
  assert.equal(demoTicket('demo-1').seat, '000101');
  assert.equal(demoTicket('missing'), null);
});

test('demo fails closed outside development or without flag', () => {
  assert.equal(demoEnabled({ NODE_ENV: 'production', MAHAVIRAA_DEMO: 'true' }), false);
  assert.equal(demoEnabled({ NODE_ENV: 'development' }), false);
  assert.equal(demoEnabled({ NODE_ENV: 'development', MAHAVIRAA_DEMO: 'true' }), true);
});
