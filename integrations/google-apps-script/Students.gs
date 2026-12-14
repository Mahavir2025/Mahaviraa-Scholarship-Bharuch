const requiredFields_ = ['StudentName', 'Standard', 'Medium', 'SeatNo'];
const optionalFields_ = ['Stream', 'Board', 'Center', 'ExamCenter', 'ExamClass', 'PdfUrl', 'DocumentStatus'];
const filterKeys_ = ['admissionStandard', 'medium', 'stream', 'board', 'centre'];
const admissionGrades_ = ['9', '10', '11'];
const currentGrades_ = ['8', '9', '10'];
const streams_ = ['Science', 'Commerce'];
const resultLimit_ = 8;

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
    streams: readMap_(values.stream, streams_),
    generation: values.generation === undefined ? new Map() : readMap_(values.generation, ['generated', 'pending']),
    released: properties.MAHAVIRAA_RELEASE_ENABLED === 'true',
  };
}

function columnIndexes_(headerRow, mappings) {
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
  return indexes;
}

function readStudents_(matrix, config, secret, dataset) {
  const indexes = columnIndexes_(matrix[0], config.headers);
  const rows = matrix.slice(1).filter(row => row.some(cell => normalize_(cell)));
  const seats = new Map();
  const records = [];
  let invalidRows = 0;

  for (const row of rows) {
    const read = field => normalize_(row[indexes.get(field)]);
    const seat = read('SeatNo');
    const seatKey = fold_(seat);
    if (seatKey) seats.set(seatKey, (seats.get(seatKey) ?? 0) + 1);

    const name = read('StudentName');
    const standard = config.standards.get(fold_(read('Standard')));
    const medium = config.mediums.get(fold_(read('Medium')));
    const admission = config.standardKind === 'current' ? admissionGrades_[currentGrades_.indexOf(standard)] : standard;
    const streamValue = fold_(read('Stream'));
    const stream = admission === '11' ? config.streams.get(streamValue) : null;
    if (!name || name.length > 160 || !seat || seat.length > 64 || !standard || !medium ||
        (admission === '11' ? !stream : streamValue !== '')) {
      invalidRows++;
      continue;
    }

    records.push({
      studentRef: mac_(`mahaviraa-student-v1\n${dataset}\n${seatKey}`, secret),
      name, seat, seatKey, admissionStandard: admission, currentStandard: currentGrades_[admissionGrades_.indexOf(admission)],
      medium, stream, board: read('Board'), centre: read('Center'), examCentre: read('ExamCenter'), examClass: read('ExamClass'),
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

function inputText_(value, maximum = 120) {
  if (typeof value !== 'string' || value.length > maximum) throw new Error('INVALID_INPUT');
  return normalize_(value);
}

function readFilters_(source) {
  if (!object_(source) || Object.keys(source).some(key => !filterKeys_.includes(key))) throw new Error('INVALID_INPUT');
  const filters = Object.fromEntries(filterKeys_.map(key => [key, inputText_(source[key] === undefined ? '' : source[key])]));
  if ((filters.admissionStandard && !admissionGrades_.includes(filters.admissionStandard)) ||
      (filters.stream && (filters.admissionStandard !== '11' || !streams_.includes(filters.stream)))) throw new Error('INVALID_INPUT');
  return filters;
}

function readInput_(operation, input) {
  if (operation === 'health') return {};
  if (operation === 'options') return readFilters_(input);
  if (operation === 'search') {
    const name = fold_(inputText_(input.name, 100));
    if (name.length < 3 || !/\p{L}/u.test(name)) throw new Error('INVALID_INPUT');
    return { name, filters: readFilters_(input.filters) };
  }
  if (typeof input.studentRef !== 'string' || !/^[a-f0-9]{64}$/.test(input.studentRef) ||
      (operation === 'ticket' && typeof input.includeDocument !== 'boolean')) throw new Error('INVALID_INPUT');
  return { studentRef: input.studentRef, includeDocument: input.includeDocument === true };
}

function options_(records, filters) {
  const unique = (rows, key) => [...new Map(rows.filter(row => row[key]).map(row => [fold_(row[key]), row[key]])).values()].sort();
  const afterStandard = filters.admissionStandard ? records.filter(row => row.admissionStandard === filters.admissionStandard) : [];
  const afterMedium = afterStandard.filter(row => !filters.medium || fold_(row.medium) === fold_(filters.medium));
  const afterStream = afterMedium.filter(row => !filters.stream || row.stream === filters.stream);
  const afterBoard = afterStream.filter(row => !filters.board || fold_(row.board) === fold_(filters.board));
  return {
    standards: admissionGrades_.filter(standard => records.some(row => row.admissionStandard === standard)),
    mediums: unique(afterStandard, 'medium'),
    streams: unique(afterMedium, 'stream'), boards: unique(afterStream, 'board'), centres: unique(afterBoard, 'centre'),
  };
}

function summary_(record) {
  const { name, currentStandard, admissionStandard, medium, stream } = record;
  return { name, currentStandard, admissionStandard, medium, stream };
}

function search_(records, input) {
  const matching = records.filter(record => fold_(record.name).includes(input.name) &&
    filterKeys_.every(key => !input.filters[key] || fold_(record[key]) === fold_(input.filters[key])));
  if (matching.length > resultLimit_) return { matches: [], truncated: true };
  const groups = new Map();
  for (const record of matching) {
    const key = JSON.stringify([fold_(record.name), record.admissionStandard, fold_(record.medium), record.stream]);
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  const matches = [...groups.values()].map(([record, ...others]) => others.length
    ? { ...summary_(record), kind: 'ambiguous', count: others.length + 1 }
    : { ...summary_(record), kind: 'selectable', studentRef: record.studentRef });
  return { matches, truncated: false };
}

function runOperation_(operation, input, sheet, config) {
  const { records, diagnostics } = sheet;
  if (operation === 'health') return { ...diagnostics, released: config.released };
  if (operation === 'options') return options_(records, input);
  if (operation === 'search') return search_(records, input);

  const record = records.find(row => row.studentRef === input.studentRef);
  if (!record) throw new Error('TICKET_UNAVAILABLE');
  const student = { ...summary_(record), studentRef: record.studentRef };
  if (operation === 'student') return student;
  const { seat, examCentre, examClass, generation, file } = record;
  const allowed = config.released && input.includeDocument;
  const status = allowed ? (file ? 'available' : 'pdf-unavailable') : 'not-released';
  return {
    student, seat, examCentre, examClass, generation,
    document: allowed && file ? { status, file } : { status },
  };
}
