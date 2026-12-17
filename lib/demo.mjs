import { examIso } from './exam-lifecycle.mjs';
import { nameRank, normalizeSeatNumber, normalizeStudentName, parseSearchCriteria, resultLimit } from './hall-ticket.mjs';

// Fictional fixtures for the local workflow. Only the API uses these records.
const records = [
  { id: 'demo-1', name: 'Mira Shah', admissionStandard: '9', currentStandard: '8', medium: 'Gujarati', seat: '000101', classroom: 'Room A1', venue: 'Demo Venue A', status: 'not-released' },
  { id: 'demo-2', name: 'Mira Patel', admissionStandard: '10', currentStandard: '9', medium: 'English', seat: '000102', classroom: 'Room B2', venue: 'Demo Venue B', status: 'pdf-unavailable' },
  { id: 'demo-3', name: 'Aarav Desai', admissionStandard: '11', currentStandard: '10', medium: 'Gujarati', seat: '00A103', classroom: 'Room A3', venue: 'Demo Venue A', status: 'not-released' },
  { id: 'demo-4', name: 'Aarav Desai', admissionStandard: '11', currentStandard: '10', medium: 'Gujarati', seat: '000104', classroom: 'Room B3', venue: 'Demo Venue B', status: 'not-released' },
  { id: 'demo-5', name: 'Aarav Desai', admissionStandard: '11', currentStandard: '10', medium: 'Gujarati', seat: '000105', classroom: 'Room A4', venue: 'Demo Venue A', status: 'not-released' },
  { id: 'demo-6', name: 'Nira Shah', admissionStandard: '11', currentStandard: '10', medium: 'English', seat: '000106', classroom: 'Room B4', venue: 'Demo Venue B', status: 'service-unavailable' },
  { id: 'demo-14', name: 'Duplicate Example', admissionStandard: '9', currentStandard: '8', medium: 'English', seat: 'DUP001', classroom: 'Room B1', venue: 'Demo Venue B', status: 'not-released' },
  { id: 'demo-15', name: 'Other Example', admissionStandard: '9', currentStandard: '8', medium: 'English', seat: 'Dup001', classroom: 'Room B2', venue: 'Demo Venue B', status: 'not-released' },
  ...['Kavya', 'Riya', 'Dev', 'Rohan', 'Diya', 'Ishaan', 'Mahi', 'Raj', 'Hiral'].map((name, index) => ({
    id: `demo-shah-${index + 1}`,
    name: `${name} Shah`,
    admissionStandard: '9',
    currentStandard: '8',
    medium: 'English',
    seat: String(index + 107).padStart(6, '0'),
    classroom: 'Room B1',
    venue: 'Demo Venue B',
    status: 'not-released',
  })),
];

const seatCounts = new Map();
for (const { seat } of records) {
  const key = normalizeSeatNumber(seat);
  seatCounts.set(key, (seatCounts.get(key) ?? 0) + 1);
}
const uniqueSeats = records.filter(({ seat }) => seatCounts.get(normalizeSeatNumber(seat)) === 1);

function studentSummary({ name, currentStandard, admissionStandard, medium, seat }) {
  return { name, currentStandard, admissionStandard, medium, seat };
}

export function searchDemo(criteria) {
  const query = parseSearchCriteria(criteria);
  if (!query) return { matches: [], truncated: false };
  const matching = [];
  for (const record of uniqueSeats) {
    if ((query.seat && normalizeSeatNumber(record.seat) !== query.seat) ||
        (query.admissionStandard && query.admissionStandard !== record.admissionStandard) ||
        (query.medium && query.medium !== normalizeStudentName(record.medium))) continue;
    const score = nameRank(record.name, query.name);
    if (score !== null) matching.push({ record, score });
  }
  matching.sort((a, b) => a.score - b.score);
  return {
    matches: matching.slice(0, resultLimit).map(({ record }) => ({ student: studentSummary(record), id: record.id })),
    truncated: matching.length > resultLimit,
  };
}

export function demoTicket(id) {
  const record = uniqueSeats.find(item => item.id === id);
  if (!record) return null;
  return {
    ...studentSummary(record), classroom: record.classroom, venue: record.venue,
    examDate: examIso, sample: true, download: { status: record.status },
  };
}

export function demoEnabled(env = process.env) {
  const mode = env.MAHAVIRAA_HALL_TICKET_MODE ?? 'mock';
  return mode === 'mock' && env.NODE_ENV === 'development' && env.MAHAVIRAA_DEMO === 'true';
}
