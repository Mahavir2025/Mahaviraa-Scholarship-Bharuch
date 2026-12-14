import test from 'node:test';
import assert from 'node:assert/strict';
import { searchDemo, demoTicket, demoEnabled } from '../lib/demo.mjs';
import { emptyFilters } from '../lib/hall-ticket.mjs';

test('searches case-insensitively, returns limited fields', () => {
  const { matches } = searchDemo(' MIRA ');
  assert.equal(matches.length, 2);
  assert.equal(matches[0].student.seat, undefined);
});

test('class transition filter uses admission standard', () => {
  const { matches } = searchDemo('mira', { ...emptyFilters, admissionStandard: '9' });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].student.currentStandard, '8');
});

test('invalid or short queries yield no records', () => {
  for (const query of [' ', 'mi', 'x'.repeat(101)]) assert.deepEqual(searchDemo(query).matches, []);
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
