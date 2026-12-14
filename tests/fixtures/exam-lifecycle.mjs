import { examples } from './answer-keys.mjs';

export const end = '2026-12-20T13:00:00+05:30';
export const publishAt = '2026-12-20T14:00:00+05:30';
export const closesAt = '2026-12-20T16:00:00+05:30';
export const resultDate = '2026-12-23';
export const resultUrl = 'https://drive.google.com/file/d/SYNTHETIC_PHASE04B_RESULTS/view';

const complete = { examEndsAt: end };
const post = '2026-12-20T15:00:00+05:30';
const withResults = { ...complete, results: { date: resultDate } };
const withEmbargo = { ...complete, answerKeysPublishAt: publishAt, clarificationOpensAt: publishAt, clarificationClosesAt: closesAt };

export const previews = {
  pre: { at: '2026-12-19T19:00:00+05:30' },
  day: { at: '2026-12-20T08:00:00+05:30' },
  'date-passed': { at: '2026-12-21T09:00:00+05:30' },
  completed: { at: '2026-12-20T13:30:00+05:30', schedule: withEmbargo, answers: examples.multiple },
  published: { at: post, schedule: { ...withEmbargo, results: { date: resultDate } }, answers: examples.multiple },
  partial: { at: post, schedule: complete, answers: examples.partial },
  closed: { at: closesAt, schedule: { ...withEmbargo, results: withResults.results }, answers: examples.multiple },
  results: { at: '2026-12-24T10:00:00+05:30', schedule: {
    ...complete, results: { date: resultDate, enabled: true, resource: { kind: 'pdf', url: resultUrl } },
  }, answers: examples.folder },
  'day-transition': { at: '2026-12-19T23:59:48+05:30', advancing: true },
  transition: { at: '2026-12-20T13:59:40+05:30', advancing: true, schedule: {
    ...withEmbargo, clarificationClosesAt: '2026-12-20T14:00:07+05:30',
  }, answers: examples.multiple },
};
