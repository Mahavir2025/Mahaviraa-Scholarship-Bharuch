import assert from 'node:assert/strict';
import test from 'node:test';
import { serviceActions } from '../lib/exam-lifecycle.mjs';
import { resolveExamExperience } from '../lib/server/exam-experience.mjs';
import { resolvePreparationKit } from '../lib/server/preparation-kit.mjs';
import { examples } from './fixtures/answer-keys.mjs';

const now = Date.parse('2026-12-14T10:00:00+05:30');
const approvedUrl = 'https://drive.google.com/drive/folders/1arLiW1lOlkOO6r-VTudRQ97xh9ktB_3d';
const fixtureUrl = 'https://drive.google.com/drive/folders/PHASE05A1_FIXTURE_FOLDER';

test('the default public kit uses the exact office destination and title', () => {
  for (const setting of [undefined, '', '{}']) {
    assert.deepEqual(resolvePreparationKit(setting, now), {
      link: { title: 'Preparation Kit', href: approvedUrl }, withdrawAt: null,
    });
  }
  assert.deepEqual(resolvePreparationKit(JSON.stringify({ enabled: true, title: 'Study material', url: fixtureUrl }), now)?.link,
    { title: 'Study material', href: fixtureUrl });
});

test('unsafe or incomplete kit overrides resolve closed without fallback URLs', () => {
  for (const setting of [
    '{invalid', 'null', '[]', 'true', '{"enabled":"true"}', '{"title":""}', '{"url":null}', '{"url":""}',
    JSON.stringify({ url: 'http://drive.google.com/drive/folders/PHASE05A1_FIXTURE_FOLDER' }),
    JSON.stringify({ url: 'https://drive.google.com/file/d/PHASE05A1_FIXTURE_FOLDER/view' }),
    JSON.stringify({ url: 'https://drive.google.com.example.invalid/drive/folders/PHASE05A1_FIXTURE_FOLDER' }),
    JSON.stringify({ url: `${fixtureUrl}?redirect=https://example.invalid` }),
    JSON.stringify({ url: fixtureUrl, title: 'https://example.invalid' }),
    JSON.stringify({ withdrawAt: '2026-12-15T09:00:00' }),
  ]) assert.equal(resolvePreparationKit(setting, now), null, setting);
});

test('withheld kit URLs are absent from the public view and refresh revision', () => {
  const a = resolveExamExperience({ now, preparationKit: JSON.stringify({ enabled: false, url: fixtureUrl }) });
  const b = resolveExamExperience({ now, preparationKit: JSON.stringify({ enabled: false, url: approvedUrl }) });
  assert.equal(a.preparationKit, null);
  assert.equal(a.stamp.revision, b.stamp.revision);
  assert.doesNotMatch(JSON.stringify(a), /PHASE05A1_FIXTURE_FOLDER|drive\.google\.com/);
});

test('withdrawal closes at the exact server instant and schedules an open-page refresh', () => {
  const raw = JSON.stringify({ url: fixtureUrl, withdrawAt: '2026-12-14T10:00:05+05:30' });
  const before = resolveExamExperience({ now, preparationKit: raw });
  assert.equal(before.preparationKit?.href, fixtureUrl);
  assert.equal(before.stamp.checkAfterMs, 5000);
  const after = resolveExamExperience({ now: now + 5000, preparationKit: raw });
  assert.equal(after.preparationKit, null);
  assert.notEqual(after.stamp.revision, before.stamp.revision);
  assert.doesNotMatch(JSON.stringify(after), /PHASE05A1_FIXTURE_FOLDER/);
});

test('preparation availability and published answer keys are independent', () => {
  const closed = resolveExamExperience({ now, answers: JSON.stringify(examples.invalid) });
  assert.equal(closed.preparationKit?.href, approvedUrl);
  assert.equal(closed.answerKeys.status, 'unavailable');
  const released = resolveExamExperience({ now, answers: JSON.stringify(examples.folder), preparationKit: '{"enabled":false}' });
  assert.equal(released.preparationKit, null);
  assert.equal(released.answerKeys.status, 'released');
});

test('CTA priority follows public readiness and preserves Coming Soon when a kit is missing', () => {
  assert.deepEqual(serviceActions('PRE_EXAM', 'unreleased', false, true), { primary: 'preparation-kit', showHallTicket: false });
  assert.deepEqual(serviceActions('PRE_EXAM', 'unreleased', true, true), { primary: 'hall-ticket', showHallTicket: true });
  assert.deepEqual(serviceActions('PRE_EXAM', 'unreleased', false, false), { primary: null, showHallTicket: false });
  assert.equal(serviceActions('EXAM_DAY', 'unreleased', false, true).primary, 'preparation-kit');
  assert.equal(serviceActions('EXAM_COMPLETED', 'unreleased', false, true).primary, 'preparation-kit');
  assert.deepEqual(serviceActions('EXAM_COMPLETED', 'partial', true, true), { primary: 'answer-keys', showHallTicket: true });
  assert.deepEqual(serviceActions('EXAM_DATE_PASSED', 'released', false, true), { primary: 'answer-keys', showHallTicket: false });
});
