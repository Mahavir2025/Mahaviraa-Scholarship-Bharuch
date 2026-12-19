import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { examDate, formatIstDate, parseTimestamp, readExamSchedule, resolveExamLifecycle, serviceActions } from '../lib/exam-lifecycle.mjs';
import { resolveExamExperience } from '../lib/server/exam-experience.mjs';
import { examples, pdfUrl, formUrl } from './fixtures/answer-keys.mjs';
import { previews, end, publishAt, closesAt, resultDate, resultUrl } from './fixtures/exam-lifecycle.mjs';

const examDay = Date.parse('2026-12-20T00:00:00+05:30');
const nextDay = Date.parse('2026-12-21T00:00:00+05:30');
const completion = Date.parse(end);
const opening = Date.parse(publishAt);
const closing = Date.parse(closesAt);
const render = (now, schedule, answers) => resolveExamExperience({ now, schedule: JSON.stringify(schedule), answers: JSON.stringify(answers) });
const timeline = (now, config) => resolveExamLifecycle(readExamSchedule(JSON.stringify(config)), now);

test('confirmed exam day activates at the first millisecond of 20 December in IST', () => {
  assert.equal(timeline(examDay - 1).phase, 'PRE_EXAM');
  assert.equal(timeline(examDay).phase, 'EXAM_DAY');
  assert.equal(timeline(examDay + 1).phase, 'EXAM_DAY');
  assert.equal(examDay, Date.parse('2026-12-19T18:30:00Z'));
  assert.equal(examDate.label, '20 December 2026');
  assert.equal(examDate.weekday, 'Sunday');
  assert.equal(examDate.zone, 'Asia/Kolkata');
});

test('the day after an unconfirmed end uses neutral messaging, without assuming completion', () => {
  assert.equal(timeline(nextDay - 1).phase, 'EXAM_DAY');
  assert.equal(timeline(nextDay).phase, 'EXAM_DATE_PASSED');
  assert.equal(timeline(nextDay + 7 * 86_400_000).phase, 'EXAM_DATE_PASSED');
});

test('confirmed completion activates exactly at the approved instant', () => {
  const config = { examStartsAt: '2026-12-20T10:00:00+05:30', examEndsAt: end };
  assert.equal(timeline(completion - 1, config).phase, 'EXAM_DAY');
  assert.equal(timeline(completion, config).phase, 'EXAM_COMPLETED');
  assert.equal(timeline(completion + 1, config).phase, 'EXAM_COMPLETED');
  assert.equal(timeline(nextDay, { examEndsAt: '2026-12-21T01:00:00+05:30' }).phase, 'EXAM_DATE_PASSED');
});

test('strict timestamp validation rejects impossible dates, offsets and local times', () => {
  for (const value of ['2026-02-30T01:00:00Z', '2026-12-20T24:00:00Z', '2026-12-20T13:00', '2026-12-20',
    '2026-12-20T13:00:00+14:01', '2026-12-20T13:00:61+05:30', '', null]) assert.equal(parseTimestamp(value), null);
  assert.equal(parseTimestamp('2026-12-20T07:30:00.123Z'), completion + 123);
  assert.equal(parseTimestamp('2026-12-20T07:30:00Z'), completion);
});

test('contradictory or invalid schedules cannot declare completion or authorize embargoed links', () => {
  for (const schedule of [
    { examEndsAt: '2026-12-19T20:00:00+05:30', answerKeysPublishAt: publishAt },
    { examStartsAt: '2026-12-20T14:00:00+05:30', examEndsAt: end, answerKeysPublishAt: publishAt },
    { examEndsAt: '2026-12-20T13:00', answerKeysPublishAt: publishAt },
  ]) {
    const result = render(nextDay, schedule, examples.multiple);
    assert.equal(result.phase, 'EXAM_DATE_PASSED');
    assert.equal(result.answerKeys.status, 'unavailable');
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_PHASE04A_STANDARD/);
  }
  assert.equal(render(opening + 1, { examEndsAt: end, answerKeysPublishAt: '2026-12-20T13:01' }, examples.folder).answerKeys.status, 'unavailable');
  assert.equal(render(opening, { examEndsAt: end, answerKeysPublishAt: '2026-12-20T12:00:00+05:30' }, examples.folder).answerKeys.status, 'unavailable');
  assert.equal(render(opening, { examEndsAt: end, clarificationOpensAt: closesAt, clarificationClosesAt: closesAt }, examples.multiple).answerKeys.clarification.status, 'unavailable');
});

test('rendered dates and lifecycle phases are independent of the server host timezone', () => {
  const source = `import { examDate, formatIstDate, readExamSchedule, resolveExamLifecycle } from './lib/exam-lifecycle.mjs';
    console.log(JSON.stringify([examDate, formatIstDate('${resultDate}'), resolveExamLifecycle(readExamSchedule(), ${examDay})]));`;
  const outputs = ['America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata'].map(TZ =>
    execFileSync(process.execPath, ['--input-type=module', '-e', source], { env: { ...process.env, TZ }, encoding: 'utf8' }));
  assert.equal(outputs[0], outputs[1]);
  assert.equal(outputs[1], outputs[2]);
  assert.equal(formatIstDate(resultDate), '23 December 2026');
});

test('embargo blocks explicitly approved keys until the exact scheduled instant', () => {
  const schedule = { examEndsAt: end, answerKeysPublishAt: publishAt };
  const before = render(opening - 1, schedule, examples.multiple);
  assert.equal(before.answerKeys.status, 'unreleased');
  assert.doesNotMatch(JSON.stringify(before.answerKeys.rows), /SYNTHETIC_PHASE04A|href/);
  assert.equal(render(opening, schedule, examples.multiple).answerKeys.rows[0].href, pdfUrl);
});

test('a passed embargo cannot authorize disabled, absent, invalid or withheld resources', () => {
  const schedule = { examEndsAt: end, answerKeysPublishAt: publishAt };
  for (const fixture of [examples.unreleased, examples.invalid, examples.missing]) {
    const { answerKeys } = render(opening + 1, schedule, fixture);
    assert.ok(answerKeys.status === 'unreleased' || answerKeys.status === 'unavailable');
    assert.doesNotMatch(JSON.stringify(answerKeys), /(?:SYNTHETIC|PRIVATE)_PHASE04A/);
  }
  const result = render(opening, schedule, examples.partial);
  assert.equal(result.answerKeys.status, 'partial');
  assert.equal(result.answerKeys.rows[0].href, pdfUrl);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_PHASE04A/);
});

test('absent schedules preserve both manual release paths', () => {
  const manual = render(completion, { examEndsAt: end }, examples.multiple);
  assert.equal(manual.answerKeys.status, 'released');
  assert.equal(manual.answerKeys.clarification.href, formUrl);
  const malformed = resolveExamExperience({ now: completion, schedule: '{invalid', answers: JSON.stringify(examples.multiple) });
  assert.equal(malformed.answerKeys.status, 'unavailable');
  assert.equal(malformed.answerKeys.clarification.status, 'unavailable');
  assert.doesNotMatch(JSON.stringify(malformed), /SYNTHETIC_PHASE04A/);
});

test('clarification opens and closes independently at the exact configured boundaries', () => {
  const schedule = { examEndsAt: end, clarificationOpensAt: publishAt, clarificationClosesAt: closesAt };
  assert.equal(render(opening - 1, schedule, examples.clarification).answerKeys.clarification.status, 'unreleased');
  for (const now of [opening, closing - 1]) {
    const { answerKeys } = render(now, schedule, examples.clarification);
    assert.equal(answerKeys.status, 'unreleased');
    assert.equal(answerKeys.clarification.href, formUrl);
  }
  const closed = render(closing, schedule, examples.multiple);
  assert.equal(closed.answerKeys.status, 'released');
  assert.deepEqual(closed.answerKeys.clarification, { status: 'closed' });
  assert.doesNotMatch(JSON.stringify(closed), /SYNTHETIC_PHASE04A_FORM/);
  assert.equal(render(opening, schedule, examples.unreleased).answerKeys.clarification.status, 'unreleased');
});

test('result dates are informational and an approved resource needs a valid destination', () => {
  const resource = { kind: 'pdf', url: resultUrl };
  assert.equal(render(examDay).results, null);
  assert.deepEqual(render(completion, { examEndsAt: end }).results, { status: 'unannounced' });
  const at = Date.parse('2026-12-24T13:00:00+05:30');
  for (const results of [{ date: resultDate, resource }, { date: resultDate, enabled: true, resource: { ...resource, url: 'http://example.invalid/' } }]) {
    const result = render(at, { examEndsAt: end, results });
    assert.equal(result.results.status, 'announced');
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_PHASE04B/);
  }
  assert.deepEqual(render(at, { examEndsAt: end, results: { date: resultDate, enabled: true, resource } }).results, { status: 'published', href: resultUrl });
  for (const date of ['2026-02-30','2026-12-19']) {
    assert.equal(render(at, { examEndsAt: end, results: { date, enabled: true, resource } }).results.status, 'unannounced');
  }
});

test('CTA priority follows public resources and Hall Ticket availability independently', () => {
  assert.deepEqual(serviceActions('PRE_EXAM', 'unreleased', false), { primary: null, showHallTicket: false });
  assert.equal(serviceActions('EXAM_DAY', 'unreleased', true).primary, 'hall-ticket');
  assert.deepEqual(serviceActions('EXAM_COMPLETED', 'unreleased', false), { primary: null, showHallTicket: false });
  assert.deepEqual(serviceActions('EXAM_COMPLETED', 'unavailable', true), { primary: 'hall-ticket', showHallTicket: true });
  assert.deepEqual(serviceActions('EXAM_COMPLETED', 'released', false), { primary: 'answer-keys', showHallTicket: false });
  assert.deepEqual(serviceActions('EXAM_COMPLETED', 'partial', true), { primary: 'answer-keys', showHallTicket: true });
});

test('stamp follows public changes, excludes withheld URLs and bounds check intervals', () => {
  const { schedule, answers } = previews.published;
  const previous = render(opening - 2000, schedule, answers);
  const newState = render(opening, schedule, answers);
  assert.equal(previous.stamp.checkAfterMs, 2000);
  assert.equal(render(opening - 1, schedule, answers).stamp.checkAfterMs, 250);
  assert.equal(newState.stamp.checkAfterMs, 300_000);
  assert.notEqual(previous.stamp.revision, newState.stamp.revision);
  assert.equal(newState.stamp.revision, render(opening + 2400, schedule, answers).stamp.revision);
  assert.notEqual(newState.stamp.revision, render(closing, schedule, answers).stamp.revision);
  const withdrawn = render(opening + 2400, schedule, {
    ...answers, catalogue: { ...answers.catalogue, enabled: false },
  });
  assert.notEqual(withdrawn.stamp.revision, newState.stamp.revision);
  assert.doesNotMatch(JSON.stringify(withdrawn.answerKeys.rows), /SYNTHETIC_PHASE04A/);
  const changed = structuredClone(answers);
  changed.catalogue.resources[0].url = changed.catalogue.resources[1].url;
  changed.clarification.url = 'https://forms.gle/UNPUBLISHED_FIXTURE';
  assert.equal(render(opening - 1, schedule, answers).stamp.revision, render(opening - 1, schedule, changed).stamp.revision);
  assert.doesNotMatch(JSON.stringify(previous.stamp), /https:|PHASE04/);
});
