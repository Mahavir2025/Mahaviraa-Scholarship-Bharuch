import { pendingLabel } from './contracts.mjs';

export function formatStandard(standard) {
  const trimmed = standard.trim();
  return trimmed.replace(/^(?:(?:standard|std)\.?\s*(?=\d|\b))+/i, '').trim() || trimmed;
}

export function displayScholarship(value) { return value ?? pendingLabel; }
export function displayRank(value) { return value === null ? pendingLabel : String(value); }
export function resultTitle(result, publication) {
  if (result.status === 'absent') return 'Student Absent';
  if (result.status === 'pending') return 'Result Yet to Be Declared';
  if (result.status === 'office-review') return 'Result Under Office Review';
  return 'Result';
}
