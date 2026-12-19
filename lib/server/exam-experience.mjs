import { createHash } from 'node:crypto';
import { readExamSchedule, resolveExamLifecycle } from '../exam-lifecycle.mjs';
import { resolveAnswerKeys } from './answer-keys.mjs';
import { resolvePreparationKit } from './preparation-kit.mjs';

const maxCheckDelay = 5 * 60_000;

function resultView(phase, availability) {
  if (availability?.status === 'published' && ['provisional', 'final'].includes(availability.publication)) {
    return { status: 'published', publication: availability.publication, href: '/results',
      label: 'Check Result' };
  }
  if (availability?.status === 'unavailable') return { status: 'unavailable' };
  if (availability?.remoteClosed) return { status: 'coming-soon' };
  return phase === 'EXAM_COMPLETED' ? { status: 'coming-soon' } : null;
}

export function resolveExamExperience({ schedule: rawSchedule, answers: rawAnswers, preparationKit: rawPreparationKit, results, now }) {
  const schedule = readExamSchedule(rawSchedule);
  const lifecycle = resolveExamLifecycle(schedule, now);
  const preparationKit = resolvePreparationKit(rawPreparationKit, now);
  const view = {
    phase: lifecycle.phase,
    answerKeys: resolveAnswerKeys(rawAnswers, lifecycle),
    results: resultView(lifecycle.phase, results),
    preparationKit: preparationKit?.link ?? null,
  };
  const revision = createHash('sha256').update(JSON.stringify(view)).digest('base64url');
  const nextBoundary = Math.min(lifecycle.nextBoundary ?? Infinity, preparationKit?.withdrawAt ?? Infinity);
  const untilBoundary = nextBoundary - now;

  const checkDelay = view.results ? Math.min(maxCheckDelay, 30_000) : maxCheckDelay;
  return { ...view, stamp: { revision, checkAfterMs: Math.max(250, Math.min(checkDelay, untilBoundary)) } };
}
