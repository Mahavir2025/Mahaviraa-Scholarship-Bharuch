import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveExamExperience } from '../lib/server/exam-experience.mjs';
import { resultsAvailability } from '../lib/server/results-config.mjs';
import { serviceActions } from '../lib/exam-lifecycle.mjs';
import { resultEnv } from './fixtures/results.mjs';
import { examples } from './fixtures/answer-keys.mjs';

const end = '2026-12-20T13:00:00+05:30'; // Fictional confirmed boundary, never production configuration.
const now = Date.parse('2026-12-20T15:00:00+05:30');
const view = (results, overrides = {}) => resolveExamExperience({ now, schedule: JSON.stringify({ examEndsAt: end }), results, ...overrides });

test('Coming Soon needs confirmed completion, not merely an elapsed exam date', () => {
  const closed = { status: 'closed' };
  for (const date of ['2026-12-19T10:00:00+05:30', '2026-12-20T10:00:00+05:30', '2026-12-21T10:00:00+05:30']) {
    assert.equal(view(closed, { schedule: '', now: Date.parse(date) }).results, null);
  }
  assert.deepEqual(view(closed).results, { status: 'coming-soon' });
  assert.equal(view(closed, { schedule: '{"examEndsAt":"invalid"}' }).results, null);
});
test('only explicit validated server publication produces portal CTAs with fixed local destinations', () => {
  for (const publication of ['provisional', 'final']) {
    const availability = resultsAvailability({ ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: publication }, new URL(resultEnv.MAHAVIRAA_RESULTS_ORIGIN).host);
    const result = view(availability).results;
    assert.deepEqual(result, { status: 'published', publication, href: '/results', label: 'Check Result' });
    assert.equal(view(availability, { schedule: '', now: Date.parse('2026-12-19T10:00:00+05:30') }).results.status, 'published');
  }
  for (const setting of [undefined, 'off', 'final@tomorrow', 'invalid']) {
    assert.deepEqual(resultsAvailability({ ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: setting }), { status: 'closed' });
  }
});
test('missing settings and foreign hosts fail closed; no artwork or sheet data participates', () => {
  assert.deepEqual(resultsAvailability({ ...resultEnv, MAHAVIRAA_RESULTS_SESSION_SECRET: '' }), { status: 'unavailable' });
  assert.deepEqual(resultsAvailability(resultEnv, 'foreign.example.invalid'), { status: 'unavailable' });
  assert.deepEqual(view({ status: 'unavailable' }).results, { status: 'unavailable' });
  assert.deepEqual(resultsAvailability({ ...resultEnv, MAHAVIRAA_RESULTS_PUBLICATION: 'off' }), { status: 'closed' });
});
test('result priority never changes independent Answer Key or Hall Ticket readiness', () => {
  const published = view({ status: 'published', publication: 'final' }).results;
  for (const status of ['released', 'partial', 'unreleased', 'unavailable']) for (const hall of [true, false]) {
    const actions = serviceActions('EXAM_COMPLETED', status, hall, true, published);
    assert.equal(actions.primary, 'results'); assert.equal(actions.showHallTicket, hall);
  }
  const before = view({ status: 'closed' }, { answers: JSON.stringify(examples.multiple) });
  const after = view({ status: 'published', publication: 'provisional' }, { answers: JSON.stringify(examples.multiple) });
  assert.deepEqual(before.answerKeys, after.answerKeys);
  assert.equal(serviceActions('EXAM_COMPLETED', after.answerKeys.status, true, true, { status: 'coming-soon' }).primary, 'answer-keys');
});
test('publication, finalization, unavailability and withdrawal all change refresh revisions', () => {
  const states = [{ status: 'closed' }, { status: 'published', publication: 'provisional' },
    { status: 'published', publication: 'final' }, { status: 'unavailable' }].map(state => view(state));
  assert.equal(new Set(states.map(state => state.stamp.revision)).size, states.length);
  for (const state of states) assert.ok(state.stamp.checkAfterMs <= 30_000);
  const withdrawn = view({ status: 'closed' });
  assert.notEqual(states[1].stamp.revision, withdrawn.stamp.revision);
  assert.deepEqual(withdrawn.results, { status: 'coming-soon' });
});
