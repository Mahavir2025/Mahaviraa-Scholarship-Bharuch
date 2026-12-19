import { createHash } from 'node:crypto';
import { formatIstDate, readExamSchedule, resolveExamLifecycle } from '../exam-lifecycle.mjs';
import { resolveAnswerKeys } from './answer-keys.mjs';
import { resourceDestination } from './answer-key-destinations.mjs';
import { resolvePreparationKit } from './preparation-kit.mjs';

const maxCheckDelay = 5 * 60_000;

function resultView(phase, config) {
  if (phase === 'PRE_EXAM' || phase === 'EXAM_DAY') return null;
  const destination = config.enabled === true && resourceDestination(config.resource?.kind, config.resource?.url);
  if (destination) return { status: 'published', href: destination.href };
  if (config.date) return { status: 'announced', date: config.date, dateLabel: formatIstDate(config.date) };
  return { status: 'unannounced' };
}

export function resolveExamExperience({ schedule: rawSchedule, answers: rawAnswers, preparationKit: rawPreparationKit, now }) {
  const schedule = readExamSchedule(rawSchedule);
  const lifecycle = resolveExamLifecycle(schedule, now);
  const preparationKit = resolvePreparationKit(rawPreparationKit, now);
  const view = {
    phase: lifecycle.phase,
    answerKeys: resolveAnswerKeys(rawAnswers, lifecycle),
    results: resultView(lifecycle.phase, schedule.results),
    preparationKit: preparationKit?.link ?? null,
  };
  const revision = createHash('sha256').update(JSON.stringify(view)).digest('base64url');
  const nextBoundary = Math.min(lifecycle.nextBoundary ?? Infinity, preparationKit?.withdrawAt ?? Infinity);
  const untilBoundary = nextBoundary - now;

  return { ...view, stamp: { revision, checkAfterMs: Math.max(250, Math.min(maxCheckDelay, untilBoundary)) } };
}
