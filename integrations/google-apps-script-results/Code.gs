// Standalone Results project only. Authentication follows the Hall Ticket protocol.
const requestWindowMs_ = 90000;
const futureSkewMs_ = 10000;
const replayKey_ = 'MAHAVIRAA_RESULTS_REQUEST_NONCES';
const operations_ = ['health', 'publicationStatus', 'search', 'searchRanked', 'result'];

function doPost(event) {
  let dataset;
  try {
    const store = PropertiesService.getScriptProperties();
    const properties = store.getProperties();
    const secret = properties.MAHAVIRAA_RESULTS_SIGNING_SECRET;
    const request = authenticate_(event, secret);
    if (!request) return json_({ ok: false, error: 'UNAUTHORIZED' });
    dataset = properties.MAHAVIRAA_RESULTS_DATASET;
    if (!['synthetic', 'mahaviraa'].includes(dataset) || request.dataset !== dataset) {
      return json_({ ok: false, error: 'DATASET_MISMATCH' });
    }
    if (!operations_.includes(request.operation) || !object_(request.input)) throw new Error('INVALID_INPUT');
    reserveNonce_(store, request);
    const publication = properties.MAHAVIRAA_RESULTS_PUBLICATION;
    if (request.operation === 'publicationStatus') {
      if (Object.keys(request.input).length) throw new Error('INVALID_INPUT');
      return json_({ ok: true, dataset, data: {
        publication: ['provisional', 'final'].includes(publication) ? publication : 'off',
      } });
    }
    if (request.operation !== 'health' && (!['provisional', 'final'].includes(publication) || request.input.publication !== publication)) {
      throw new Error('UNPUBLISHED');
    }
    const config = sheetConfig_(properties);
    const input = readInput_(request.operation, request.input, config);
    const header = Sheets.Spreadsheets.Values.get(config.spreadsheetId, `${config.rangePrefix}A1:ZZ1`, {
      majorDimension: 'ROWS', valueRenderOption: 'FORMATTED_VALUE',
    }).values?.[0] ?? [];
    validateHeaders_(header, config.mapping);
    if (request.operation === 'health') return json_({ ok: true, dataset, data: { headersValid: true } });
    const identity = ['StudentName', 'AdmissionStandard', 'SeatNo', ...(config.mapping.Medium ? ['Medium'] : [])];
    const columns = readColumns_(config, identity);
    const records = readStudents_(columns, config, secret, dataset);
    const data = request.operation === 'result' ? selectedResult_(records, input, config, secret, dataset, publication) : search_(records, input);
    return json_({ ok: true, dataset, data });
  } catch (error) {
    const known = ['UNAUTHORIZED', 'REPLAYED', 'TOO_MANY_REQUESTS', 'CONFIGURATION', 'INVALID_HEADERS',
      'INVALID_INPUT', 'RESULT_UNAVAILABLE', 'UNPUBLISHED'];
    return json_({ ok: false, dataset, error: known.includes(error?.message) ? error.message : 'UNAVAILABLE' });
  }
}

function object_(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
function mac_(value, secret) {
  return Utilities.computeHmacSha256Signature(value, secret, Utilities.Charset.UTF_8)
    .map(byte => (byte & 255).toString(16).padStart(2, '0')).join('');
}
function authenticate_(event, secret) {
  const body = event && event.postData && event.postData.contents;
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret) || typeof body !== 'string' || body.length > 8192) return null;
  try {
    const { payload, signature } = JSON.parse(body);
    if (typeof payload !== 'string' || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) return null;
    const expected = mac_(payload, secret);
    let difference = 0;
    for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
    if (difference !== 0) return null;
    const request = JSON.parse(payload);
    if (!object_(request) || request.version !== 1 || !Number.isSafeInteger(request.timestamp) ||
        typeof request.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(request.nonce)) return null;
    const now = Date.now();
    return request.timestamp > now - requestWindowMs_ && request.timestamp <= now + futureSkewMs_ ? request : null;
  } catch { return null; }
}
function reserveNonce_(store, request) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('UNAVAILABLE');
  try {
    const now = Date.now();
    if (request.timestamp <= now - requestWindowMs_) throw new Error('UNAUTHORIZED');
    const stored = JSON.parse(store.getProperty(replayKey_) ?? '[]');
    if (!Array.isArray(stored) || stored.length > 128 || stored.some(entry =>
      !Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' ||
      !/^[a-f0-9]{32}$/.test(entry[0]) || !Number.isSafeInteger(entry[1]))) throw new Error('UNAVAILABLE');
    const active = stored.filter(([, expires]) => expires > now);
    if (active.some(([nonce]) => nonce === request.nonce)) throw new Error('REPLAYED');
    if (active.length >= 128) throw new Error('TOO_MANY_REQUESTS');
    active.push([request.nonce, request.timestamp + requestWindowMs_]);
    store.setProperty(replayKey_, JSON.stringify(active));
  } finally { lock.releaseLock(); }
}
