// Adapted from Genius 360 result mapping. Scholarship and rank are never derived.
import { maximumMarks } from './contracts.mjs';

export const normalizeText = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
const decimal = /^(?:\d+(?:\.\d+)?|\.\d+)$/;

function boundedDecimal(value, maximum) {
  if (!decimal.test(value)) return null;
  const number = Number(value);
  const [whole, fraction = ''] = value.split('.');
  if (!Number.isFinite(number) || number > maximum || (Number(whole) === maximum && /[1-9]/.test(fraction))) return null;
  return number;
}

function decimalDisplay(value) {
  const [whole, fraction = ''] = value.split('.');
  const integer = whole.replace(/^0+(?=\d)/, '') || '0';
  const places = fraction.replace(/0+$/, '');
  return places ? integer + '.' + places : integer;
}

export function resultFromFields(student, fields, publication = 'final') {
  const marks = normalizeText(fields.marks);
  if (!marks) return { ...student, status: 'pending' };
  if (/^ab$/i.test(marks)) return { ...student, status: 'absent' };
  const obtained = boundedDecimal(marks, maximumMarks);
  if (obtained === null) return { ...student, status: 'office-review' };
  const percent = normalizeText(fields.scholarship).replace(/\s*%$/, '');
  const scholarship = boundedDecimal(percent, 100);
  const rankText = normalizeText(fields.rank);
  const rank = /^\d+$/.test(rankText) ? Number(rankText) : 0;
  return {
    ...student, status: 'declared', marks: obtained, maximum: maximumMarks,
    scholarship: publication !== 'final' || scholarship === null ? null : decimalDisplay(percent) + '%',
    rank: publication === 'final' && Number.isSafeInteger(rank) && rank > 0 ? rank : null,
  };
}
