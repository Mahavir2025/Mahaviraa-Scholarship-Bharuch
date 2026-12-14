import { emptyFilters, normalizeStudentName, resultLimit, validFilters, validStudentName } from './hall-ticket.mjs';

// Fictional fixtures for the local workflow. Only the API uses these records.
const records = [
  { id: 'demo-1', name: 'Mira Shah', admissionStandard: '9', currentStandard: '8', medium: 'Gujarati', stream: null, seat: '000101', centre: 'Demo Centre A', status: 'not-released' },
  { id: 'demo-2', name: 'Mira Patel', admissionStandard: '10', currentStandard: '9', medium: 'English', stream: null, seat: '000102', centre: 'Demo Centre B', status: 'pdf-unavailable' },
  { id: 'demo-3', name: 'Aarav Desai', admissionStandard: '11', currentStandard: '10', medium: 'Gujarati', stream: 'Science', seat: '000103', centre: 'Demo Centre A', status: 'not-released' },
  { id: 'demo-4', name: 'Aarav Desai', admissionStandard: '11', currentStandard: '10', medium: 'Gujarati', stream: 'Commerce', seat: '000104', centre: 'Demo Centre B', status: 'not-released' },
  { id: 'demo-5', name: 'Aarav Desai', admissionStandard: '11', currentStandard: '10', medium: 'Gujarati', stream: 'Commerce', seat: '000105', centre: 'Demo Centre A', status: 'not-released' },
  { id: 'demo-6', name: 'Nira Shah', admissionStandard: '11', currentStandard: '10', medium: 'English', stream: 'Commerce', seat: '000106', centre: 'Demo Centre B', status: 'service-unavailable' },
  ...['Kavya', 'Riya', 'Dev', 'Rohan', 'Diya', 'Ishaan', 'Mahi'].map((name, index) => ({
    id: `demo-${index + 7}`,
    name: `${name} Shah`,
    admissionStandard: '9',
    currentStandard: '8',
    medium: 'English',
    stream: null,
    seat: String(index + 107).padStart(6, '0'),
    centre: 'Demo Centre B',
    status: 'not-released',
  })),
];

export function searchDemo(name, filters = emptyFilters) {
  if (!validStudentName(name) || !validFilters(filters)) return { matches: [], truncated: false };
  const query = normalizeStudentName(name);
  const matching = records.filter(record => normalizeStudentName(record.name).includes(query)
    && (!filters.admissionStandard || filters.admissionStandard === record.admissionStandard)
    && (!filters.medium || filters.medium === record.medium)
    && (!filters.stream || filters.stream === record.stream));
  if (matching.length > resultLimit) return { matches: [], truncated: true };

  const groups = new Map();
  for (const { id, name, currentStandard, admissionStandard, medium, stream } of matching) {
    const key = JSON.stringify([normalizeStudentName(name), admissionStandard, medium, stream]);
    const group = groups.get(key);
    if (group) {
      group.ids.push(id);
    } else {
      groups.set(key, { student: { name, currentStandard, admissionStandard, medium, stream }, ids: [id] });
    }
  }
  return { matches: [...groups.values()], truncated: false };
}

export function demoTicket(id) {
  const record = records.find(item => item.id === id);
  if (!record) return null;
  const { name, currentStandard, admissionStandard, medium, stream, seat, centre, status } = record;
  return {
    name, currentStandard, admissionStandard, medium, stream, seat, centre,
    examDate: '2026-12-20', sample: true, download: { status },
  };
}

export function demoEnabled(env = process.env) {
  const mode = env.MAHAVIRAA_HALL_TICKET_MODE ?? 'mock';
  return mode === 'mock' && env.NODE_ENV === 'development' && env.MAHAVIRAA_DEMO === 'true';
}
