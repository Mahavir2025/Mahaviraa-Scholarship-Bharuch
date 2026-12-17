import { randomBytes } from 'node:crypto';
import { examIso } from '../exam-lifecycle.mjs';
import { parseSearchCriteria } from '../hall-ticket.mjs';
import { createLiveHallTicketService } from './hall-ticket-live.mjs';
import { approvedDriveDestination, fail, inputBody, privateHeaders, publicError, reply } from './hall-ticket-portal.mjs';
import {
  checkCaptcha, clearGrantCookie, createPublicGuards, issueCaptcha, newGrant, publicHallTicketConfig, readGrant, sealGrant,
} from './hall-ticket-public-security.mjs';

const referencePattern = /^[a-f0-9]{32}$/;
const guardsPerInstance = createPublicGuards();

export function createPublicHallTicketPortal({ env = process.env, transport, now = Date.now, guards = guardsPerInstance } = {}) {
  const config = publicHallTicketConfig(env);
  if (!config) return null;
  const expectedHost = new URL(config.origin).host;
  const servesHost = host => host === expectedHost;
  const live = createLiveHallTicketService({ env, transport, policy: {
    validateSession: context => context.expiresAt > now() ? context : null,
    rateLimit: () => true, // Requests are rate-limited at the portal boundary before invoking the adapter.
    authorize: ({ operation, session, input }) => operation === 'search' ? session.captcha === true : session.studentRef === input.studentRef,
    isSelectedRegistration: ({ session, input }) => session.studentRef === input.studentRef,
    approveDownload: ({ session }) => session.download === true,
  } });

  function onPublicationHost(request) {
    // Next can normalize request.url to its internal listener. Host is the domain served by Vercel.
    return servesHost(request.headers.get('host') ?? new URL(request.url).host);
  }

  function limit(request, operation) {
    const retry = guards.limit(config, request, operation, now());
    if (retry) fail('TOO_MANY_REQUESTS', retry);
  }

  async function challenge(request, render) {
    try {
      const origin = request.headers.get('origin');
      const fetchSite = request.headers.get('sec-fetch-site');
      if (request.method !== 'GET' || !onPublicationHost(request) ||
          (origin && origin !== config.origin) || (fetchSite && !['same-origin', 'none'].includes(fetchSite))) fail('ACCESS_DENIED');
      limit(request, 'challenge');
      const { answer, token } = issueCaptcha(config, now());
      const png = await render(answer);
      return new Response(await png.arrayBuffer(), { headers: { ...privateHeaders, 'Content-Type': 'image/png', 'X-Hall-Ticket-Challenge': token } });
    } catch (error) {
      return publicError(error);
    }
  }

  async function search(request, body) {
    let stage = 'rate-limit';
    try {
      limit(request, 'search');
      stage = 'input-validation';
      const { operation: _operation, captcha, ...input } = body;
      const criteria = parseSearchCriteria(input);
      if (!criteria) fail('INVALID_INPUT');
      stage = 'captcha-validation';
      const time = now();
      const solved = checkCaptcha(config, captcha?.token, captcha?.answer, time);
      if (solved.code) fail(solved.code);
      stage = 'replay-protection';
      const replay = guards.redeem(solved.nonce, solved.expiresAt, time);
      if (replay) fail(replay);
      if (!solved.valid) fail('CAPTCHA_FAILED');
      stage = 'apps-script-search';
      const { matches, truncated } = await live.search(criteria, { captcha: true, expiresAt: solved.expiresAt });
      stage = 'search-response';
      const selections = [];
      const results = matches.map(({ studentRef, ...student }) => {
        const ref = randomBytes(16).toString('hex');
        selections.push({ ref, studentRef });
        return { ...student, ref };
      });
      const issuedAt = now();
      const cookie = results.length ? sealGrant(config, newGrant(selections, issuedAt), issuedAt) : clearGrantCookie();
      return reply({ matches: results, truncated }, 200, { 'Set-Cookie': cookie });
    } catch (error) {
      if (error && typeof error === 'object' && error.stage === undefined) error.stage = stage;
      return publicError(error);
    }
  }

  async function handle(request, pdfRef) {
    try {
      if (!onPublicationHost(request)) fail('ACCESS_DENIED');
      const body = await inputBody(request, config);
      const operation = pdfRef === undefined ? body.operation : 'download';
      if (operation === 'search') return await search(request, body);
      if (operation === 'reset') {
        limit(request, operation);
        return reply({ reset: true }, 200, { 'Set-Cookie': clearGrantCookie() });
      }

      const ref = operation === 'ticket' ? body.ref : pdfRef;
      if (!['ticket', 'download'].includes(operation) || typeof ref !== 'string' || !referencePattern.test(ref)) fail('INVALID_INPUT');
      limit(request, operation);
      const { grant, code } = readGrant(config, request.headers.get('cookie'), now());
      if (!grant) fail(code);
      const selected = grant.matches.find(match => match.ref === ref);
      if (!selected || (operation === 'download' && grant.selected !== ref)) fail('ACCESS_DENIED');

      const { student: { studentRef: _studentRef, ...student }, classroom, venue, document } = await live.ticket(selected.studentRef, {
        expiresAt: grant.expiresAt, studentRef: selected.studentRef, download: true,
      });
      if (grant.expiresAt <= now()) fail('VERIFICATION_EXPIRED');
      const destination = document.status === 'available' && approvedDriveDestination(document.downloadUrl);
      if (operation === 'download') {
        if (document.status === 'not-released') fail('NOT_RELEASED');
        if (!destination) fail('PDF_UNAVAILABLE');
        return reply({ destination });
      }
      const download = destination ? { status: 'available', href: '/api/hall-ticket/pdf/' + ref }
        : { status: document.status === 'available' ? 'pdf-unavailable' : document.status };
      return reply({ ticket: { ...student, classroom, venue, sample: false, examDate: examIso, download } }, 200,
        { 'Set-Cookie': sealGrant(config, { ...grant, selected: ref }, now()) });
    } catch (error) {
      return publicError(error);
    }
  }

  return { challenge, handle, servesHost };
}
