export const transitions = [
  { currentStandard: '8', admissionStandard: '9' },
  { currentStandard: '9', admissionStandard: '10' },
  { currentStandard: '10', admissionStandard: '11' },
];

export const media = ['English', 'Gujarati'];
export const streams = ['Science', 'Commerce'];
export const emptyFilters = { admissionStandard: '', medium: '', stream: '' };
export const maxNameLength = 100;
export const resultLimit = 8;
export const turnstileAction = 'mahaviraa_hall_ticket';

export function normalizeStudentName(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function validStudentName(value) {
  if (typeof value !== 'string' || value.length > maxNameLength) return false;
  const name = normalizeStudentName(value);
  return name.length >= 3 && /\p{L}/u.test(name);
}

export function validFilters(value) {
  if (!value || typeof value !== 'object') return false;
  const { admissionStandard, medium, stream } = value;
  return (admissionStandard === '' || transitions.some(item => item.admissionStandard === admissionStandard))
    && (medium === '' || media.includes(medium))
    && (stream === '' || (admissionStandard === '11' && streams.includes(stream)));
}
