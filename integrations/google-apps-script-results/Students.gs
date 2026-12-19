const requiredFields_ = ['StudentName', 'AdmissionStandard', 'SeatNo', 'Marks', 'ScholarshipPercentage', 'Rank'];
const identityFields_ = ['StudentName', 'AdmissionStandard', 'SeatNo', 'Medium'];
const admissionGrades_ = ['9', '10', '11'];
const currentGrades_ = ['8', '9', '10'];
const resultLimit_ = 10;
const maxRows_ = 5000;
const officialTab_ = 'Mahaviraa Hall Ticket';
const officialMapping_ = {
  StudentName: { column: 'B', header: 'StudentName' },
  AdmissionStandard: { column: 'C', header: 'Standard' },
  Medium: { column: 'D', header: 'Medium' },
  SeatNo: { column: 'I', header: 'SeatNo' },
  Marks: { column: 'P', header: 'Marks' },
  ScholarshipPercentage: { column: 'Q', header: 'Scholarship PR' },
  Rank: { column: 'R', header: 'Rank' },
};

function normalize_(value) { return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : ''; }
function fold_(value) { return normalize_(value).toLowerCase(); }
function validSeat_(value) { return value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value); }
function columnIndex_(column) { return [...column].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1; }

function valueMap_(source, allowed) {
  if (!object_(source) || !Object.keys(source).length) throw new Error('CONFIGURATION');
  const map = new Map();
  for (const [key, value] of Object.entries(source)) {
    if (!fold_(key) || typeof value !== 'string' || !normalize_(value) || value.length > 120 ||
        map.has(fold_(key)) || (allowed && !allowed.includes(value))) throw new Error('CONFIGURATION');
    map.set(fold_(key), normalize_(value));
  }
  return map;
}
function sheetConfig_(properties) {
  const spreadsheetId = properties.MAHAVIRAA_RESULTS_SPREADSHEET_ID;
  const tab = properties.MAHAVIRAA_RESULTS_SHEET_TAB;
  const standardKind = properties.MAHAVIRAA_RESULTS_STANDARD_KIND;
  if (typeof spreadsheetId !== 'string' || !/^[A-Za-z0-9_-]{15,160}$/.test(spreadsheetId) ||
      typeof tab !== 'string' || !tab.trim() || tab.length > 100 || !['current', 'admission'].includes(standardKind)) throw new Error('CONFIGURATION');
  let mapping, values;
  try {
    mapping = JSON.parse(properties.MAHAVIRAA_RESULTS_HEADER_MAP);
    values = JSON.parse(properties.MAHAVIRAA_RESULTS_VALUE_MAP);
  } catch { throw new Error('CONFIGURATION'); }
  if (!object_(mapping) || !object_(values) || requiredFields_.some(field => !Object.hasOwn(mapping, field)) ||
      Object.keys(mapping).some(field => !requiredFields_.concat('Medium').includes(field))) throw new Error('CONFIGURATION');
  const columns = new Set(), headers = new Set();
  for (const item of Object.values(mapping)) {
    if (!object_(item) || Object.keys(item).length !== 2 || typeof item.header !== 'string' || !item.header.trim() ||
        item.header.length > 160 || /[\u0000-\u001f\u007f]/u.test(item.header) || typeof item.column !== 'string' ||
        !/^[A-Z]{1,2}$/.test(item.column) || columns.has(item.column) || headers.has(item.header)) throw new Error('CONFIGURATION');
    columns.add(item.column); headers.add(item.header);
  }
  if (properties.MAHAVIRAA_RESULTS_DATASET === 'mahaviraa' && (tab !== officialTab_ ||
      Object.entries(officialMapping_).some(([field, approved]) =>
        mapping[field]?.column !== approved.column || mapping[field]?.header !== approved.header))) throw new Error('CONFIGURATION');
  return { spreadsheetId, mapping, standardKind, rangePrefix: `'${tab.replace(/'/g, "''")}'!`,
    standards: valueMap_(values.standard, standardKind === 'current' ? currentGrades_ : admissionGrades_),
    mediums: mapping.Medium ? valueMap_(values.medium) : null };
}
function validateHeaders_(header, mapping) {
  for (const { column, header: approved } of Object.values(mapping)) {
    if (header[columnIndex_(column)] !== approved || header.filter(value => value === approved).length !== 1) throw new Error('INVALID_HEADERS');
  }
}
function readColumns_(config, fields, row) {
  const ranges = fields.map(field => {
    const column = config.mapping[field].column;
    return config.rangePrefix + (row ? `${column}${row}:${column}${row}` : `${column}2:${column}`);
  });
  const response = Sheets.Spreadsheets.Values.batchGet(config.spreadsheetId, {
    ranges, majorDimension: 'ROWS', valueRenderOption: 'FORMATTED_VALUE',
  });
  if (!Array.isArray(response.valueRanges) || response.valueRanges.length !== fields.length) throw new Error('UNAVAILABLE');
  return Object.fromEntries(fields.map((field, index) => {
    const values = response.valueRanges[index].values ?? [];
    if (!Array.isArray(values) || values.length > (row ? 1 : maxRows_)) throw new Error('UNAVAILABLE');
    return [field, values.map(cells => {
      const value = cells[0] ?? '';
      if (typeof value !== 'string') throw new Error('UNAVAILABLE');
      return value;
    })];
  }));
}
function readStudents_(columns, config, secret, dataset) {
  const count = Math.max(0, ...Object.values(columns).map(values => values.length));
  const records = [], seats = new Map();
  for (let index = 0; index < count; index++) {
    const read = field => normalize_(columns[field]?.[index] ?? '');
    const name = read('StudentName'), seat = read('SeatNo'), seatKey = seat.toLowerCase();
    if (seatKey) seats.set(seatKey, (seats.get(seatKey) ?? 0) + 1);
    const sourceStandard = config.standards.get(fold_(read('AdmissionStandard')));
    const admissionStandard = config.standardKind === 'current' ? admissionGrades_[currentGrades_.indexOf(sourceStandard)] : sourceStandard;
    const medium = config.mediums?.get(fold_(read('Medium')));
    if (!name || name.length > 160 || /[\u0000-\u001f\u007f]/u.test(name) || !validSeat_(seat) ||
        !admissionStandard || (config.mediums && !medium)) continue;
    const summary = { name, admissionStandard, seat, ...(medium && { medium }) };
    records.push({ ...summary, seatKey, sheetRow: index + 2,
      studentRef: mac_(`mahaviraa-results-student-v1\n${dataset}\n${JSON.stringify(summary)}`, secret) });
  }
  return records.filter(record => seats.get(record.seatKey) === 1);
}
function readInput_(operation, input, config) {
  if (operation === 'health') {
    if (Object.keys(input).length) throw new Error('INVALID_INPUT');
    return {};
  }
  if (operation === 'result') {
    if (Object.keys(input).some(key => !['studentRef', 'publication'].includes(key)) ||
        typeof input.studentRef !== 'string' || !/^[a-f0-9]{64}$/.test(input.studentRef)) throw new Error('INVALID_INPUT');
    return { studentRef: input.studentRef };
  }
  const { name = '', seat = '', admissionStandard = '', medium = '' } = input;
  if (Object.keys(input).some(key => !['name', 'seat', 'admissionStandard', 'medium', 'publication'].includes(key)) ||
      typeof name !== 'string' || name.length > 100 || typeof seat !== 'string' || seat.length > 64 ||
      !['', ...admissionGrades_].includes(admissionStandard) || typeof medium !== 'string' || medium.length > 120 ||
      /[\u0000-\u001f\u007f]/u.test(medium) || (medium && !config.mediums)) throw new Error('INVALID_INPUT');
  const nameKey = fold_(name), seatKey = seat.trim().toLowerCase();
  if ((nameKey && seatKey) || (operation === 'search' && (!validSeat_(seatKey) || nameKey || admissionStandard || medium)) ||
      (operation === 'searchRanked' && (seatKey || (nameKey.match(/\p{L}/gu)?.length ?? 0) < 3 ||
        !/^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(nameKey)))) throw new Error('INVALID_INPUT');
  return { name: nameKey, seat: seatKey, admissionStandard, medium: fold_(medium) };
}
// Same ranking as lib/hall-ticket.mjs and the working Hall Ticket adapter.
function nameRank_(name, query) {
  if (!query) return 0;
  const normalized = fold_(name);
  if (normalized === query) return 0;
  const words = normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const terms = [...new Set(query.match(/[\p{L}\p{M}\p{N}]+/gu))];
  let worst = 0, total = 0;
  for (const term of terms) {
    let score = 3;
    for (const word of words) {
      if (word === term) { score = 0; break; }
      if (word.startsWith(term)) score = Math.min(score, 1);
      else if (word.includes(term)) score = Math.min(score, 2);
    }
    if (score === 3) return null;
    worst = Math.max(worst, score); total += score;
  }
  return 1 + worst * (2 * terms.length + 1) + total;
}
function summary_(record) {
  const { name, admissionStandard, seat, medium, studentRef } = record;
  return { name, admissionStandard, seat, ...(medium && { medium }), studentRef };
}
function search_(records, input) {
  const matches = [];
  for (const record of records) {
    if ((input.seat && record.seatKey !== input.seat) ||
        (input.admissionStandard && record.admissionStandard !== input.admissionStandard) ||
        (input.medium && fold_(record.medium ?? '') !== input.medium)) continue;
    const rank = nameRank_(record.name, input.name);
    if (rank !== null) matches.push({ record, rank });
  }
  matches.sort((a, b) => a.rank - b.rank);
  return { matches: matches.slice(0, resultLimit_).map(({ record }) => summary_(record)), truncated: matches.length > resultLimit_ };
}
function selectedResult_(records, input, config, secret, dataset, publication) {
  const selected = records.find(record => record.studentRef === input.studentRef);
  if (!selected) throw new Error('RESULT_UNAVAILABLE');
  const fields = ['Marks', ...(publication === 'final' ? ['ScholarshipPercentage', 'Rank'] : [])];
  // Re-read the selected identity with the result cells. Reassignment fails closed.
  const identity = identityFields_.filter(field => config.mapping[field]);
  const columns = readColumns_(config, identity.concat(fields), selected.sheetRow);
  const reread = readStudents_(columns, config, secret, dataset)[0];
  if (!reread || reread.studentRef !== selected.studentRef) {
    throw new Error('RESULT_UNAVAILABLE');
  }
  return { student: summary_(selected), fields: {
    marks: columns.Marks[0] ?? '', scholarship: columns.ScholarshipPercentage?.[0] ?? '', rank: columns.Rank?.[0] ?? '',
  } };
}
