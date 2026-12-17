export const maxNameLength = 100;
export const maxSeatLength = 64;
export const resultLimit = 8;

export function normalizeStudentName(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function validStudentName(value) {
  if (typeof value !== 'string' || value.length > maxNameLength) return false;
  const name = normalizeStudentName(value);
  return name.length <= maxNameLength && (name.match(/\p{L}/gu)?.length ?? 0) >= 3 && /^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(name);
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
      Object.keys(value).some(key => key !== 'name' && key !== 'seat')) return null;
  const { name = '', seat = '' } = value;
  if (typeof name !== 'string' || name.length > maxNameLength ||
      typeof seat !== 'string' || seat.length > maxSeatLength ||
      (name.trim() && !validStudentName(name)) || (seat.trim() && !validSeatNumber(seat))) return null;
  const criteria = { name: normalizeStudentName(name), seat: normalizeSeatNumber(seat) };
  return criteria.name || criteria.seat ? criteria : null;
}
