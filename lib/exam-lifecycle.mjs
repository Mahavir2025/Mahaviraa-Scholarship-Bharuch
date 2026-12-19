const zone = 'Asia/Kolkata';
const istOffset = '+05:30';
const dayMs = 86_400_000;
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: zone });
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: zone });

export function istDateStart(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const utc = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== value) return null;
  return Date.parse(`${value}T00:00:00${istOffset}`);
}

export function parseTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{3})?)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.test(value)) return null;
  return istDateStart(value.slice(0, 10)) === null ? null : Date.parse(value);
}

export const examIso = '2026-12-20';
const examDayStart = istDateStart(examIso);
const examDayEnd = examDayStart + dayMs;

export const examDate = Object.freeze({
  iso: examIso,
  label: dateFormat.format(examDayStart),
  weekday: weekdayFormat.format(examDayStart),
  zone,
});

export function formatIstDate(date) {
  return dateFormat.format(istDateStart(date));
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function boundary(value) {
  if (value === undefined) return { at: null, invalid: false };
  const at = parseTimestamp(value);
  return { at, invalid: at === null };
}

export function readExamSchedule(raw) {
  let config = {};
  let malformed = false;
  if (raw !== undefined && raw !== '') {
    try {
      config = JSON.parse(raw);
    } catch {
      config = null;
    }
    malformed = !isRecord(config);
    if (malformed) config = {};
  }

  const start = boundary(config.examStartsAt);
  const end = boundary(config.examEndsAt);
  const invalidTimeline = start.invalid || end.invalid ||
    (start.at !== null && (start.at < examDayStart || start.at >= examDayEnd)) ||
    (end.at !== null && (end.at <= examDayStart || (start.at !== null && end.at <= start.at)));
  const endsAt = invalidTimeline ? null : end.at;
  const earliestRelease = endsAt ?? examDayStart;

  const keys = boundary(config.answerKeysPublishAt);
  const opens = boundary(config.clarificationOpensAt);
  const closes = boundary(config.clarificationClosesAt);
  const invalidKeys = malformed || keys.invalid ||
    (keys.at !== null && (invalidTimeline || keys.at < earliestRelease));
  const invalidClarification = malformed || opens.invalid || closes.invalid ||
    (opens.at !== null && (invalidTimeline || opens.at < earliestRelease)) ||
    (closes.at !== null && (invalidTimeline || closes.at <= (opens.at ?? earliestRelease)));

  const resultDate = config.results?.date;
  const resultDay = istDateStart(resultDate);
  const completionDay = examDayStart + Math.floor((earliestRelease - examDayStart) / dayMs) * dayMs;
  const invalidResults = malformed || (config.results !== undefined && !isRecord(config.results)) ||
    (resultDate !== undefined && (resultDay === null || resultDay < completionDay));

  return {
    endsAt,
    answerKeys: { at: keys.at, invalid: invalidKeys },
    clarification: { opensAt: opens.at, closesAt: closes.at, invalid: invalidClarification },
    results: invalidResults ? {} : { ...config.results },
  };
}

export function resolveExamLifecycle(schedule, now) {
  const { endsAt, answerKeys, clarification } = schedule;
  let phase = 'PRE_EXAM';
  if (endsAt !== null && now >= endsAt) phase = 'EXAM_COMPLETED';
  else if (now >= examDayEnd) phase = 'EXAM_DATE_PASSED';
  else if (now >= examDayStart) phase = 'EXAM_DAY';

  const keysGate = answerKeys.invalid ? 'invalid' : answerKeys.at !== null && now < answerKeys.at ? 'pending' : 'open';
  let clarificationGate = 'open';
  if (clarification.invalid) clarificationGate = 'invalid';
  else if (clarification.closesAt !== null && now >= clarification.closesAt) clarificationGate = 'closed';
  else if (clarification.opensAt !== null && now < clarification.opensAt) clarificationGate = 'pending';

  const nextBoundary = [examDayStart, endsAt, ...(endsAt === null || endsAt > examDayEnd ? [examDayEnd] : []),
    ...(answerKeys.invalid ? [] : [answerKeys.at]),
    ...(clarification.invalid ? [] : [clarification.opensAt, clarification.closesAt])]
    .filter(at => at !== null && at > now).sort((a, b) => a - b)[0] ?? null;

  return { phase, keysGate, clarificationGate, nextBoundary };
}

export function serviceActions(phase, answerKeysStatus, hallTicketAvailable, preparationKitAvailable, results) {
  const keysAvailable = answerKeysStatus === 'released' || answerKeysStatus === 'partial';
  const afterExamDate = phase === 'EXAM_COMPLETED' || phase === 'EXAM_DATE_PASSED';

  let primary = null;
  if (results?.status === 'published') primary = 'results';
  else if (keysAvailable && afterExamDate) primary = 'answer-keys';
  else if (hallTicketAvailable) primary = 'hall-ticket';
  else if (preparationKitAvailable) primary = 'preparation-kit';
  else if (keysAvailable) primary = 'answer-keys';

  return { primary, showHallTicket: hallTicketAvailable, ...(results !== undefined && { results }) };
}
