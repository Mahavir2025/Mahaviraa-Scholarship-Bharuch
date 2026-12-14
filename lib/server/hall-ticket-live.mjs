import { createHmac, randomBytes } from 'node:crypto';
import { normalizeStudentName, validStudentName } from '../hall-ticket.mjs';

const upstreamErrors = new Set([
  'UNAUTHORIZED', 'REPLAYED', 'TOO_MANY_REQUESTS', 'INVALID_INPUT', 'CONFIGURATION',
  'INVALID_HEADERS', 'DATASET_MISMATCH', 'TICKET_UNAVAILABLE', 'UNAVAILABLE',
]);
const referencePattern = /^[a-f0-9]{64}$/;
const filterKeys = ['admissionStandard', 'medium', 'stream', 'board', 'centre'];

export class LiveHallTicketError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function fail(code = 'UNAVAILABLE') {
  throw new LiveHallTicketError(code);
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseUrl(value) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function liveConfig(env) {
  const endpoint = parseUrl(env.MAHAVIRAA_APPS_SCRIPT_URL);
  const dataset = env.MAHAVIRAA_LIVE_DATASET;
  const secret = env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET;
  if (env.MAHAVIRAA_HALL_TICKET_MODE !== 'live' || !['synthetic', 'mahaviraa'].includes(dataset) ||
      (env.NODE_ENV === 'production' && dataset !== 'mahaviraa') ||
      !endpoint || endpoint.origin !== 'https://script.google.com' || endpoint.username || endpoint.password ||
      !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname) || endpoint.search || endpoint.hash ||
      typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) fail();

  return { endpoint, dataset, secret, released: env.MAHAVIRAA_LIVE_PDF_RELEASE === 'true' };
}

export function signedRequest(secret, dataset, operation, input, { timestamp = Date.now(), nonce = randomBytes(16).toString('hex') } = {}) {
  const payload = JSON.stringify({ version: 1, operation, dataset, timestamp, nonce, input });
  const signature = createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return { payload, signature };
}

async function readUpstream(config, operation, input, transport, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs);
  const body = JSON.stringify(signedRequest(config.secret, config.dataset, operation, input));
  try {
    let response = await transport(config.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, redirect: 'manual', cache: 'no-store', signal,
    });
    if ([301, 302, 303].includes(response.status)) {
      const destination = parseUrl(response.headers.get('location'));
      await response.body?.cancel();
      if (!destination || destination.origin !== 'https://script.googleusercontent.com' ||
          destination.username || destination.password || destination.hash) fail();
      response = await transport(destination, { method: 'GET', redirect: 'error', cache: 'no-store', signal });
    }
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel();
      fail();
    }
    const envelope = await response.json();
    if (!object(envelope)) fail();
    if (envelope.ok === false && upstreamErrors.has(envelope.error) &&
        (envelope.dataset === config.dataset || (envelope.dataset === undefined &&
          ['DATASET_MISMATCH', 'UNAUTHORIZED'].includes(envelope.error)))) fail(envelope.error);
    if (envelope.ok !== true || envelope.dataset !== config.dataset || !object(envelope.data)) fail();
    return envelope.data;
  } catch (error) {
    if (error instanceof LiveHallTicketError) throw error;
    if (signal.aborted || ['TimeoutError', 'AbortError'].includes(error?.name)) fail('UPSTREAM_TIMEOUT');
    fail();
  }
}

function checkedText(value, max, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f]/u.test(value) || (!allowEmpty && !value.trim())) fail();
  return value;
}

function filtersInput(input) {
  if (!object(input) || Object.keys(input).some(key => !filterKeys.includes(key))) fail('INVALID_INPUT');
  const filters = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value !== 'string' || value.length > 120 || /[\u0000-\u001f\u007f]/u.test(value)) fail('INVALID_INPUT');
    filters[key] = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  }
  if ((filters.admissionStandard && !['9', '10', '11'].includes(filters.admissionStandard)) ||
      (filters.stream && (filters.admissionStandard !== '11' || !['Science', 'Commerce'].includes(filters.stream)))) fail('INVALID_INPUT');
  return filters;
}

function checkedStudent(student) {
  if (!object(student)) fail();
  const index = ['9', '10', '11'].indexOf(student.admissionStandard);
  if (index < 0 || student.currentStandard !== ['8', '9', '10'][index] ||
      (index === 2 ? !['Science', 'Commerce'].includes(student.stream) : student.stream !== null)) fail();
  return {
    name: checkedText(student.name, 160), currentStandard: student.currentStandard,
    admissionStandard: student.admissionStandard, medium: checkedText(student.medium, 120), stream: student.stream,
  };
}

function checkedRecord(student, ref) {
  const result = checkedStudent(student);
  if (typeof ref !== 'string' || !referencePattern.test(ref) || student.studentRef !== ref) fail();
  return { ...result, studentRef: ref };
}

function checkedSearch(data) {
  if (!Array.isArray(data.matches) || data.matches.length > 8 || typeof data.truncated !== 'boolean' ||
      (data.truncated && data.matches.length)) fail();
  const refs = new Set();
  const matches = data.matches.map(match => {
    const student = checkedStudent(match);
    if (match.kind === 'ambiguous' && Number.isSafeInteger(match.count) && match.count >= 2 && match.count <= 8) {
      return { ...student, kind: 'ambiguous', count: match.count };
    }
    if (match.kind !== 'selectable' || typeof match.studentRef !== 'string' || !referencePattern.test(match.studentRef) || refs.has(match.studentRef)) fail();
    refs.add(match.studentRef);
    return { ...student, kind: 'selectable', studentRef: match.studentRef };
  });
  return { matches, truncated: data.truncated };
}

function checkedOptions(data) {
  return Object.fromEntries(['standards', 'mediums', 'streams', 'boards', 'centres'].map(key => {
    const list = data[key];
    if (!Array.isArray(list) || list.length > 1000) fail();
    return [key, list.map(value => checkedText(value, 120))];
  }));
}

function checkedHealth(data, dataset) {
  if (data.headersValid !== true || typeof data.released !== 'boolean') fail();
  const counts = Object.fromEntries(['totalRows', 'usableRows', 'invalidRows', 'duplicateSeatNumbers', 'validPdfReferences'].map(key => {
    if (!Number.isSafeInteger(data[key]) || data[key] < 0) fail();
    return [key, data[key]];
  }));
  return { dataset, headersValid: true, released: data.released, ...counts };
}

function checkedDocument(document, includeDocument) {
  if (!object(document)) fail();
  if (['not-released', 'pdf-unavailable'].includes(document.status)) return { status: document.status };
  const file = document.file;
  if (!includeDocument || document.status !== 'available' || !object(file) ||
      typeof file.id !== 'string' || !/^[A-Za-z0-9_-]{10,128}$/.test(file.id) ||
      (file.resourceKey !== undefined && (typeof file.resourceKey !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(file.resourceKey)))) fail();
  const download = new URL('https://drive.google.com/uc');
  download.searchParams.set('export', 'download');
  download.searchParams.set('id', file.id);
  if (file.resourceKey !== undefined) download.searchParams.set('resourcekey', file.resourceKey);
  return { status: 'available', downloadUrl: download.toString() };
}

function checkedTicket(data, ref, includeDocument) {
  if (!['generated', 'pending', 'unknown'].includes(data.generation)) fail();
  return {
    student: checkedRecord(data.student, ref), seat: checkedText(data.seat, 64),
    examCentre: checkedText(data.examCentre, 160, true), examClass: checkedText(data.examClass, 160, true),
    generation: data.generation, document: checkedDocument(data.document, includeDocument),
  };
}

export function createLiveHallTicketService({ env = process.env, transport = fetch, timeoutMs = 10000, policy } = {}) {
  const config = liveConfig(env);
  const upstream = (operation, input) => readUpstream(config, operation, input, transport, timeoutMs);

  async function authorize(operation, context, input) {
    try {
      const session = await policy?.validateSession?.(context);
      if (!object(session)) fail('VERIFICATION_REQUIRED');
      const access = { operation, session, input };
      if (await policy.rateLimit?.(access) !== true) fail('TOO_MANY_REQUESTS');
      if (await policy.authorize?.(access) !== true) fail('ACCESS_DENIED');
      if (input.studentRef !== undefined && await policy.isSelectedRegistration?.(access) !== true) fail('ACCESS_DENIED');
      return access;
    } catch (error) {
      if (error instanceof LiveHallTicketError) throw error;
      fail();
    }
  }

  async function releaseApproved(access) {
    if (!config.released) return false;
    try {
      return await policy.approveDownload?.(access) === true;
    } catch {
      fail();
    }
  }

  return {
    health: async () => checkedHealth(await upstream('health', {}), config.dataset),
    options: async (filters, context) => {
      const input = filtersInput(filters);
      await authorize('options', context, input);
      return checkedOptions(await upstream('options', input));
    },
    search: async (criteria, context) => {
      if (!object(criteria) || !validStudentName(criteria.name)) fail('INVALID_INPUT');
      const input = { name: normalizeStudentName(criteria.name), filters: filtersInput(criteria.filters) };
      await authorize('search', context, input);
      return checkedSearch(await upstream('search', input));
    },
    student: async (studentRef, context) => {
      if (typeof studentRef !== 'string' || !referencePattern.test(studentRef)) fail('INVALID_INPUT');
      const input = { studentRef };
      await authorize('student', context, input);
      return checkedRecord(await upstream('student', input), studentRef);
    },
    ticket: async (studentRef, context) => {
      if (typeof studentRef !== 'string' || !referencePattern.test(studentRef)) fail('INVALID_INPUT');
      const access = await authorize('ticket', context, { studentRef });
      const includeDocument = await releaseApproved(access);
      const ticket = await upstream('ticket', { studentRef, includeDocument });
      return checkedTicket(ticket, studentRef, includeDocument);
    },
  };
}
