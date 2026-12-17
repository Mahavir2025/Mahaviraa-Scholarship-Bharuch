import { randomBytes } from 'node:crypto';
import { examIso } from '../exam-lifecycle.mjs';
import { parseSearchCriteria } from '../hall-ticket.mjs';
import { localAcceptanceConfig } from './hall-ticket-local-policy.mjs';
import { createLiveHallTicketService, LiveHallTicketError } from './hall-ticket-live.mjs';
import { issueSession, privateKey, readSession, sessionCookie } from './hall-ticket-verification.mjs';

const referencePattern = /^[a-f0-9]{32}$/;
const windowSeconds = 60;
const limits = {
  verify: [8], search: [16, 8], select: [14, 6], ticket: [16, 8], download: [8, 4], reset: [10],
};
const statuses = {
  INVALID_INPUT: 400, VERIFICATION_REQUIRED: 403, VERIFICATION_EXPIRED: 403, CAPTCHA_FAILED: 403,
  CAPTCHA_EXPIRED: 403, ACCESS_DENIED: 403, TICKET_UNAVAILABLE: 404, PDF_UNAVAILABLE: 404,
  SEARCH_CHANGED: 409, NOT_RELEASED: 409, TOO_MANY_REQUESTS: 429, SEARCH_UPGRADE_REQUIRED: 503, UNAVAILABLE: 503,
};

export function fail(code, retryAfter) {
  const error = new LiveHallTicketError(code);
  error.retryAfter = retryAfter;
  throw error;
}

export const privateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };

export function reply(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: { ...privateHeaders, ...headers },
  });
}

export function unavailableHallTicket() {
  return reply({ code: 'UNAVAILABLE' }, 503);
}

export function publicError(error) {
  const code = error instanceof LiveHallTicketError && Object.hasOwn(statuses, error.code) ? error.code : 'UNAVAILABLE';
  if (code === 'UNAVAILABLE') {
    const safeClasses = new Set(['LiveHallTicketError', 'TypeError', 'RangeError', 'SyntaxError', 'Error']);
    const errorClass = error instanceof Error && safeClasses.has(error.name) ? error.name : 'Error';
    const errorCode = typeof error?.code === 'string' && /^[A-Z_]{1,40}$/.test(error.code) ? error.code : null;
    const stage = typeof error?.stage === 'string' && /^[a-z-]{1,40}$/.test(error.stage) ? error.stage : 'portal';
    const upstreamStatus = Number.isInteger(error?.upstreamStatus) && error.upstreamStatus >= 100 && error.upstreamStatus <= 599
      ? error.upstreamStatus : null;
    console.error(JSON.stringify({ event: 'hall-ticket-unavailable', stage, errorClass, errorCode, upstreamStatus }));
  }
  const headers = code === 'TOO_MANY_REQUESTS' ? { 'Retry-After': String(error.retryAfter ?? 60) } : {};
  return reply({ code }, statuses[code], headers);
}

export async function inputBody(request, config) {
  if (request.method !== 'POST' || request.headers.get('origin') !== config.origin ||
      request.headers.get('sec-fetch-site') === 'cross-site') fail('ACCESS_DENIED');
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '') || !request.body) fail('INVALID_INPUT');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let raw = '';
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        fail('INVALID_INPUT');
      }
      raw += decoder.decode(value, { stream: true });
    }
    const parsed = JSON.parse(raw + decoder.decode());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('INVALID_INPUT');
    return parsed;
  } catch {
    fail('INVALID_INPUT');
  } finally {
    reader.releaseLock();
  }
}

export function approvedDriveDestination(value) {
  try {
    const url = new URL(value);
    if (url.origin !== 'https://drive.google.com' || url.pathname !== '/uc' || url.username || url.password || url.hash) return null;
    const params = url.searchParams;
    const id = params.get('id');
    const resourceKey = params.get('resourcekey');
    if (params.get('export') !== 'download' || !id || !/^[A-Za-z0-9_-]{10,128}$/.test(id) ||
        (resourceKey !== null && !/^[A-Za-z0-9_-]{1,256}$/.test(resourceKey)) ||
        params.size !== (resourceKey === null ? 2 : 3)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function createLocalHallTicketPortal({ env = process.env, store, transport, now = Date.now } = {}) {
  const config = localAcceptanceConfig(env);
  if (!config) return null;

  const isOperator = request => config.isOperator(request.headers.get('authorization'));
  const portal = createHallTicketPortal({
    env, store, transport, now,
    trustedSource: () => 'loopback-acceptance',
    access: {
      allowSearch: ({ request }) => isOperator(request),
      allowRecord: ({ request, studentRef }) => isOperator(request) && config.isApprovedRecord(studentRef),
      allowDownload: () => false,
    },
  }, config, token => {
    if (token !== undefined) fail('INVALID_INPUT');
  });

  return portal && {
    handle: (request, pdfRef) => isOperator(request) ? portal.handle(request, pdfRef) : reply({ code: 'ACCESS_DENIED' }, 403),
  };
}

function createHallTicketPortal({ env = process.env, store, access, trustedSource, transport, now = Date.now }, config, verifyAccess) {
  if (!config || typeof trustedSource !== 'function' ||
      !['get', 'compareAndSet', 'consume', 'claim'].every(method => typeof store?.[method] === 'function') ||
      !['allowSearch', 'allowRecord', 'allowDownload'].every(method => typeof access?.[method] === 'function')) return null;

  const live = createLiveHallTicketService({ env, transport, policy: {
    validateSession: context => context.session.expiresAt > now() ? context : null,
    rateLimit: async ({ operation, session: context }) => {
      await limit(context.request, operation === 'student' ? 'select' : operation, context.session);
      return true;
    },
    authorize: ({ operation, session: { request, session }, input }) => input.studentRef
      ? access.allowRecord({ request, session, studentRef: input.studentRef })
      : access.allowSearch({ request, session, operation, input }),
    isSelectedRegistration: async ({ session: context, input }) => {
      const state = await sessionState(context.session);
      return state.selected?.studentRef === input.studentRef && state.selected?.ref === context.ref;
    },
    approveDownload: ({ session: { request, session }, input }) => access.allowDownload({ request, session, studentRef: input.studentRef }),
  } });

  async function limit(request, operation, session) {
    const source = await trustedSource(request);
    if (typeof source !== 'string' || !source || source.length > 256) fail('UNAVAILABLE');
    const [networkLimit, sessionLimit] = limits[operation];
    const checks = [[privateKey(config, 'network', source), networkLimit]];
    if (session && sessionLimit) checks.push([privateKey(config, 'session-rate', session.id), sessionLimit]);
    for (const [identifier, maximum] of checks) {
      const retry = await store.consume(`${operation}:${identifier}`, maximum, windowSeconds);
      if (!Number.isInteger(retry) || retry < 0 || retry > windowSeconds) fail('UNAVAILABLE');
      if (retry > 0) fail('TOO_MANY_REQUESTS', retry);
    }
  }

  const readCookie = request => readSession(config, request.headers.get('cookie'), now());
  const sessionKey = session => privateKey(config, 'state', session.id);

  async function sessionState(session) {
    if (session.expiresAt <= now()) fail('VERIFICATION_EXPIRED');
    const state = await store.get(sessionKey(session));
    if (!state || state.expiresAt !== session.expiresAt) fail('VERIFICATION_REQUIRED');
    return state;
  }

  async function replace(session, expected, matches, selected) {
    if (session.expiresAt <= now()) fail('VERIFICATION_EXPIRED');
    const state = { revision: randomBytes(16).toString('hex'), expiresAt: session.expiresAt, matches, selected };
    if (await store.compareAndSet(sessionKey(session), expected, state) !== true) fail('SEARCH_CHANGED');
    return state;
  }

  async function clear(request) {
    const { session } = readCookie(request);
    if (session) {
      const state = await store.get(sessionKey(session));
      if (state && await store.compareAndSet(sessionKey(session), state.revision, null) !== true) fail('SEARCH_CHANGED');
    }
  }

  async function verify(request, token) {
    await limit(request, 'verify');
    await verifyAccess(token);
    await clear(request);
    const { session, token: cookie } = issueSession(config, now());
    await replace(session, null, [], null);
    return reply({ verified: true }, 200, { 'Set-Cookie': sessionCookie(cookie) });
  }

  async function search(request, session, state, body) {
    const { operation, ...criteria } = body;
    if (!parseSearchCriteria(criteria)) fail('INVALID_INPUT');
    const active = await replace(session, state.revision, [], null);
    const result = await live.search(criteria, { request, session });
    const matches = [];
    const selection = [];
    for (const entry of result.matches) {
      const { studentRef, ...student } = entry;
      if (await access.allowRecord({ request, session, studentRef }) !== true) continue;
      const ref = randomBytes(16).toString('hex');
      selection.push({ ref, studentRef });
      matches.push({ ...student, ref });
    }
    await replace(session, active.revision, selection, null);
    return reply({ matches, truncated: result.truncated });
  }

  async function select(request, session, state, ref) {
    await limit(request, 'select', session);
    const selected = state.matches.find(match => match.ref === ref);
    if (!selected || await access.allowRecord({ request, session, studentRef: selected.studentRef }) !== true) fail('ACCESS_DENIED');
    const active = await replace(session, state.revision, state.matches, selected);
    const ticket = await live.ticket(selected.studentRef, { request, session, ref });
    if ((await sessionState(session)).revision !== active.revision) fail('SEARCH_CHANGED');
    const { student: { studentRef, ...student }, classroom, venue, document } = ticket;
    const pdfReady = document.status === 'available' && approvedDriveDestination(document.downloadUrl);
    const download = pdfReady ? { status: 'available', href: `/api/hall-ticket/pdf/${ref}` }
      : { status: document.status === 'available' ? 'pdf-unavailable' : document.status };
    return reply({ ticket: {
      ...student, classroom, venue, sample: false, examDate: examIso, download,
    } });
  }

  async function download(request, session, state, ref) {
    await limit(request, 'download', session);
    if (state.selected?.ref !== ref ||
        await access.allowDownload({ request, session, studentRef: state.selected.studentRef }) !== true) fail('ACCESS_DENIED');
    const ticket = await live.ticket(state.selected.studentRef, { request, session, ref });
    if ((await sessionState(session)).revision !== state.revision) fail('SEARCH_CHANGED');
    if (ticket.document.status === 'not-released') fail('NOT_RELEASED');
    const destination = ticket.document.status === 'available' && approvedDriveDestination(ticket.document.downloadUrl);
    if (!destination) fail('PDF_UNAVAILABLE');
    return reply({ destination });
  }

  async function handle(request, pdfRef) {
    try {
      const body = await inputBody(request, config);
      if (pdfRef === undefined && body.operation === 'verify') return await verify(request, body.token);
      const cookie = readCookie(request);

      if (pdfRef === undefined && body.operation === 'reset') {
        await limit(request, 'reset');
        await clear(request);
        return reply({ reset: true }, 200, { 'Set-Cookie': sessionCookie() });
      }
      if (!cookie.session) fail(cookie.code);
      const { session } = cookie;
      const state = await sessionState(session);
      if (pdfRef !== undefined) {
        if (typeof pdfRef !== 'string' || !referencePattern.test(pdfRef)) fail('INVALID_INPUT');
        return await download(request, session, state, pdfRef);
      }
      if (body.operation === 'search') return await search(request, session, state, body);
      if (body.operation === 'ticket' && typeof body.ref === 'string' && referencePattern.test(body.ref)) {
        return await select(request, session, state, body.ref);
      }
      fail('INVALID_INPUT');
    } catch (error) {
      return publicError(error);
    }
  }

  return { handle };
}
