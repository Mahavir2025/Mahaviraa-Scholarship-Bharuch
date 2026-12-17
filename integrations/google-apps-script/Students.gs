const requiredFields_ = ['StudentName', 'Standard', 'Medium', 'SeatNo', 'ExamClass', 'ExamCenter', 'PdfUrl'];
const optionalFields_ = ['DocumentStatus'];
const officialColumns_ = { StudentName: 1, SeatNo: 8, ExamClass: 9, ExamCenter: 10, PdfUrl: 12 };
const officialHeaders_ = { StudentName: 'StudentName', SeatNo: 'SeatNo', PdfUrl: 'Merged Doc URL - Hall Ticket' };
const admissionGrades_ = ['9', '10', '11'];
const currentGrades_ = ['8', '9', '10'];
const legacyResultLimit_ = 8;
const resultLimit_ = 10;

function normalize_(value) {
  return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
}

function fold_(value) {
  return normalize_(value).toLowerCase();
}

function readMap_(source, allowed) {
  if (!object_(source)) throw new Error('CONFIGURATION');
  const result = new Map();
  for (const [key, value] of Object.entries(source)) {
    const canonical = normalize_(value);
    const lookup = fold_(key);
    if (!lookup || !canonical || canonical.length > 120 || result.has(lookup) || (allowed && !allowed.includes(canonical))) {
      throw new Error('CONFIGURATION');
    }
    result.set(lookup, canonical);
  }
  if (!result.size) throw new Error('CONFIGURATION');
  return result;
}

function sheetConfig_(properties) {
  const spreadsheetId = properties.MAHAVIRAA_SPREADSHEET_ID;
  const tab = properties.MAHAVIRAA_SHEET_TAB;
  const standardKind = properties.MAHAVIRAA_STANDARD_KIND;
  if (typeof spreadsheetId !== 'string' || !/^[A-Za-z0-9_-]{15,160}$/.test(spreadsheetId) ||
      typeof tab !== 'string' || !tab.trim() || tab.length > 100 || !['current', 'admission'].includes(standardKind)) {
    throw new Error('CONFIGURATION');
  }
  let headers;
  let values;
  try {
    headers = JSON.parse(properties.MAHAVIRAA_HEADER_MAP);
    values = JSON.parse(properties.MAHAVIRAA_VALUE_MAP);
  } catch {
    throw new Error('CONFIGURATION');
  }
  if (!object_(headers) || !object_(values) || requiredFields_.some(field => !normalize_(headers[field])) ||
      Object.keys(headers).some(field => !requiredFields_.concat(optionalFields_).includes(field))) {
    throw new Error('CONFIGURATION');
  }
  return {
    spreadsheetId, tab, headers, standardKind,
    standards: readMap_(values.standard, standardKind === 'current' ? currentGrades_ : admissionGrades_),
    mediums: readMap_(values.medium),
    generation: values.generation === undefined ? new Map() : readMap_(values.generation, ['generated', 'pending']),
    released: properties.MAHAVIRAA_RELEASE_ENABLED === 'true',
  };
}

function columnIndexes_(headerRow, mappings, dataset) {
  if (!Array.isArray(headerRow)) throw new Error('INVALID_HEADERS');
  const headers = headerRow.map(fold_);
  const indexes = new Map();
  for (const [field, label] of Object.entries(mappings)) {
    const normalized = fold_(label);
    const index = headers.indexOf(normalized);
    if (!normalized || index < 0 || index !== headers.lastIndexOf(normalized) || [...indexes.values()].includes(index)) {
      throw new Error('INVALID_HEADERS');
    }
    indexes.set(field, index);
  }
  if (dataset === 'mahaviraa' && Object.entries(officialColumns_).some(([field, index]) =>
    indexes.get(field) !== index || (officialHeaders_[field] && headers[index] !== fold_(officialHeaders_[field])))) {
    throw new Error('INVALID_HEADERS');
  }
  return indexes;
}

function readStudents_(matrix, config, secret, dataset) {
  const indexes = columnIndexes_(matrix[0], config.headers, dataset);
  const rows = matrix.slice(1).filter(row => row.some(cell => normalize_(cell)));
  const seats = new Map();
  const records = [];
  let invalidRows = 0;

  for (const row of rows) {
    const read = field => normalize_(row[indexes.get(field)]);
    const seat = read('SeatNo');
    const seatKey = seat.toLowerCase();
    if (seatKey) seats.set(seatKey, (seats.get(seatKey) ?? 0) + 1);

    const name = read('StudentName');
    const standard = config.standards.get(fold_(read('Standard')));
    const medium = config.mediums.get(fold_(read('Medium')));
    const admission = config.standardKind === 'current' ? admissionGrades_[currentGrades_.indexOf(standard)] : standard;
    if (!name || name.length > 160 || !validSeat_(seat) || !standard || !medium) {
      invalidRows++;
      continue;
    }

    records.push({
      studentRef: mac_(`mahaviraa-student-v2\n${dataset}\n${seatKey}\n${fold_(name)}`, secret),
      name, seat, seatKey, admissionStandard: admission, currentStandard: currentGrades_[admissionGrades_.indexOf(admission)],
      medium, venue: read('ExamCenter'), classroom: read('ExamClass'),
      generation: config.generation.get(fold_(read('DocumentStatus'))) ?? 'unknown', file: driveFile_(read('PdfUrl')),
    });
  }
  const usable = records.filter(record => seats.get(record.seatKey) === 1);
  return {
    records: usable,
    diagnostics: {
      headersValid: true, totalRows: rows.length, usableRows: usable.length, invalidRows,
      duplicateSeatNumbers: [...seats.values()].filter(count => count > 1).length,
      validPdfReferences: usable.filter(record => record.file).length,
    },
  };
}

function driveFile_(value) {
  if (!value || value.length > 2048 || /[\\\s#]/u.test(value)) return null;
  const url = /^https:\/\/drive\.google\.com\/(?:file\/d\/([A-Za-z0-9_-]{10,128})(?:\/(?:view|preview|edit))?\/?|(open|uc))(?:\?([^#]*))?$/iu.exec(value);
  if (!url) return null;
  const params = new Map();
  try {
    for (const pair of (url[3] || '').split('&').filter(Boolean)) {
      const separator = pair.indexOf('=');
      const key = decodeURIComponent(separator < 0 ? pair : pair.slice(0, separator)).toLowerCase();
      const value = decodeURIComponent(separator < 0 ? '' : pair.slice(separator + 1));
      if (key !== 'id' && key !== 'resourcekey') continue;
      if (params.has(key)) return null;
      params.set(key, value);
    }
  } catch {
    return null;
  }
  if (url[1] && params.has('id')) return null;
  const id = url[1] || params.get('id');
  const resourceKey = params.get('resourcekey');
  if (!id || !/^[A-Za-z0-9_-]{10,128}$/.test(id) ||
      (resourceKey !== undefined && !/^[A-Za-z0-9_-]{1,256}$/.test(resourceKey))) return null;
  return resourceKey === undefined ? { id } : { id, resourceKey };
}

function validSeat_(value) {
  return value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value);
}

function readInput_(operation, input) {
  if (operation === 'health') return {};
  if (operation === 'search' || operation === 'searchRanked') {
    const { name = '', seat = '', admissionStandard = '', medium = '' } = input;
    const allowed = operation === 'searchRanked' ? ['name', 'seat', 'admissionStandard', 'medium'] : ['name', 'seat'];
    if (Object.keys(input).some(key => !allowed.includes(key)) ||
        typeof name !== 'string' || name.length > 100 || typeof seat !== 'string' || seat.length > 64 ||
        !['', ...admissionGrades_].includes(admissionStandard) ||
        typeof medium !== 'string' || medium.length > 120 || /[\u0000-\u001f\u007f]/u.test(medium)) {
      throw new Error('INVALID_INPUT');
    }
    // Keep validation aligned with lib/hall-ticket.mjs in the Next.js application.
    const nameKey = fold_(name);
    const seatText = seat.trim();
    const mediumKey = fold_(medium);
    if ((!nameKey && !seatText) || (!nameKey && (admissionStandard || mediumKey)) ||
        (nameKey && (nameKey.length > 100 || (nameKey.match(/\p{L}/gu)?.length ?? 0) < 3 || !/^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(nameKey))) ||
        (seatText && !validSeat_(seatText))) throw new Error('INVALID_INPUT');
    return { name: nameKey, seat: seatText.toLowerCase(), admissionStandard, medium: mediumKey };
  }
  if (typeof input.studentRef !== 'string' || !/^[a-f0-9]{64}$/.test(input.studentRef) ||
      (operation === 'ticket' && typeof input.includeDocument !== 'boolean')) throw new Error('INVALID_INPUT');
  return { studentRef: input.studentRef, includeDocument: input.includeDocument === true };
}

function summary_(record) {
  const { name, seat, currentStandard, admissionStandard, medium } = record;
  return { name, seat, currentStandard, admissionStandard, medium };
}

function search_(records, input) {
  const matches = [];
  for (const record of records) {
    if ((input.name && !fold_(record.name).includes(input.name)) ||
        (input.seat && record.seatKey !== input.seat)) continue;
    if (matches.length === legacyResultLimit_) return { matches: [], truncated: true };
    matches.push({ ...summary_(record), studentRef: record.studentRef });
  }
  return { matches, truncated: false };
}

// Keep in sync with nameRank in lib/hall-ticket.mjs.
function nameRank_(name, query) {
  if (!query) return 0;
  const normalized = fold_(name);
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

function rankedSearch_(records, input) {
  const ranked = [];
  for (const record of records) {
    if ((input.seat && record.seatKey !== input.seat) ||
        (input.admissionStandard && record.admissionStandard !== input.admissionStandard) ||
        (input.medium && fold_(record.medium) !== input.medium)) continue;
    const score = nameRank_(record.name, input.name);
    if (score !== null) ranked.push({ record, score });
  }
  // Stable sort keeps sheet order for equally relevant matches.
  ranked.sort((a, b) => a.score - b.score);
  return {
    matches: ranked.slice(0, resultLimit_).map(({ record }) => ({ ...summary_(record), studentRef: record.studentRef })),
    truncated: ranked.length > resultLimit_,
  };
}

function runOperation_(operation, input, sheet, config) {
  const { records, diagnostics } = sheet;
  if (operation === 'health') return { ...diagnostics, released: config.released };
  if (operation === 'search') return search_(records, input);
  if (operation === 'searchRanked') return rankedSearch_(records, input);

  const record = records.find(row => row.studentRef === input.studentRef);
  if (!record) throw new Error('TICKET_UNAVAILABLE');
  const student = { ...summary_(record), studentRef: record.studentRef };
  if (operation === 'student') return student;
  const { venue, classroom, generation, file } = record;
  const allowed = config.released && input.includeDocument;
  const status = allowed ? (file ? 'available' : 'pdf-unavailable') : 'not-released';
  return {
    student, venue, classroom, generation,
    document: allowed && file ? { status, file } : { status },
  };
}
