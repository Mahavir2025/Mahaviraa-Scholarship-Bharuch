export const maxNameLength = 100;
export const maxSeatLength = 64;
export const resultLimit = 10;

export function normalizeStudentName(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function validStudentName(value) {
  if (typeof value !== 'string' || value.length > maxNameLength) return false;
  const name = normalizeStudentName(value);
  return name.length <= maxNameLength && (name.match(/\p{L}/gu)?.length ?? 0) >= 3 && /^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(name);
}

// Keep this score aligned with nameRank_ in Students.gs. Lower scores rank first.
export function nameRank(name, query) {
  if (!query) return 0;
  const normalized = normalizeStudentName(name);
  if (normalized === query) return 0;
  const words = normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const terms = [...new Set(query.match(/[\p{L}\p{M}\p{N}]+/gu))];
  let worst = 0;
  let total = 0;
  for (const term of terms) {
    let score = 3;
    for (const word of words) {
      if (word === term) { score = 0; break; }
      if (word.startsWith(term)) score = Math.min(score, 1);
      else if (word.includes(term)) score = Math.min(score, 2);
    }
    if (score === 3) return null;
    worst = Math.max(worst, score);
    total += score;
  }
  return 1 + worst * (2 * terms.length + 1) + total;
}

export function normalizeSeatNumber(value) {
  return value.trim().toLowerCase();
}

export function validSeatNumber(value) {
  return typeof value === 'string' && value.length <= maxSeatLength &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value.trim());
}

export function parseSearchCriteria(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !['name', 'seat', 'admissionStandard', 'medium'].includes(key))) return null;
  const { name = '', seat = '', admissionStandard = '', medium = '' } = value;
  if (typeof name !== 'string' || name.length > maxNameLength ||
      typeof seat !== 'string' || seat.length > maxSeatLength ||
      !['', '9', '10', '11'].includes(admissionStandard) ||
      typeof medium !== 'string' || medium.length > 120 || /[\u0000-\u001f\u007f]/u.test(medium) ||
      (name.trim() && !validStudentName(name)) || (seat.trim() && !validSeatNumber(seat))) return null;
  const mediumKey = normalizeStudentName(medium);
  const criteria = { name: normalizeStudentName(name), seat: normalizeSeatNumber(seat) };
  if ((!criteria.name && !criteria.seat) || (!criteria.name && (admissionStandard || mediumKey))) return null;
  return { ...criteria, ...(admissionStandard && { admissionStandard }), ...(mediumKey && { medium: mediumKey }) };
}
