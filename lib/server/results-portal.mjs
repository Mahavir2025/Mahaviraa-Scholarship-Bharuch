import { randomBytes } from 'node:crypto';
import { parseSearchCriteria } from '../hall-ticket.mjs';
import { inputBody, privateHeaders, reply } from './hall-ticket-portal.mjs';
import { LiveHallTicketError } from './hall-ticket-live.mjs';
import { checkCaptcha, clearGrantCookie, createPublicGuards, issueCaptcha, newGrant, readGrant, sealGrant } from './hall-ticket-public-security.mjs';
import { ResultsError, resultsAvailability, resultsConfig, resultsPublication } from './results-config.mjs';
import { createResultsService } from './results-live.mjs';
import { artworkMetadata, readResultsArtwork } from './results-artwork.mjs';
import { readResultsPublication } from './results-publication.mjs';

const guardsPerInstance = createPublicGuards({ challenge: 45, search: 24, result: 30, reset: 20 });
const statuses = { UNPUBLISHED: 403, ACCESS_DENIED: 403, INVALID_INPUT: 400, CAPTCHA_FAILED: 403, CAPTCHA_EXPIRED: 403,
  VERIFICATION_REQUIRED: 403, VERIFICATION_EXPIRED: 403, RESULT_UNAVAILABLE: 404, TOO_MANY_REQUESTS: 429, UNAVAILABLE: 503 };
const publicRef = /^[a-f0-9]{32}$/;
function fail(code, retryAfter) { throw new ResultsError(code, retryAfter); }
function errorReply(error) {
  const code = (error instanceof ResultsError || error instanceof LiveHallTicketError) && Object.hasOwn(statuses, error.code)
    ? error.code : 'UNAVAILABLE';
  return reply({ code }, statuses[code], code === 'TOO_MANY_REQUESTS' ? { 'Retry-After': String(error.retryAfter ?? 60) } : {});
}
function publicationRequired(env) {
  const publication = resultsPublication(env);
  if (publication === 'off') fail('UNPUBLISHED');
  return publication;
}

export function resultsStatus(env = process.env, host, state = resultsAvailability(env, host)) {
  return reply(state.status === 'published' ? { open: true, publication: state.publication } : { open: false, publication: 'off' });
}

export function createResultsPortal({ env = process.env, transport, now = Date.now, guards = guardsPerInstance,
  artworkReader = readResultsArtwork, localPreview = false, publicationReader = readResultsPublication } = {}) {
  function context(request) {
    const publication = publicationRequired(env);
    const config = resultsConfig(env);
    if ((request.headers.get('host') ?? new URL(request.url).host) !== new URL(config.origin).host) fail('ACCESS_DENIED');
    return { config, publication };
  }
  function limit(config, request, operation) {
    const retry = guards.limit(config, request, operation, now());
    if (retry) fail('TOO_MANY_REQUESTS', retry);
  }
  async function stillPublished(publication) {
    if (publicationRequired(env) !== publication) fail('VERIFICATION_EXPIRED');
    const state = await publicationReader({ env, transport });
    if (state.status === 'closed') fail('UNPUBLISHED');
    if (state.status !== 'published' || state.publication !== publication) fail('UNAVAILABLE');
    if (publicationRequired(env) !== publication) fail('VERIFICATION_EXPIRED');
  }
  return {
    async challenge(request, render) {
      try {
        const { config, publication } = context(request);
        const origin = request.headers.get('origin');
        const fetchSite = request.headers.get('sec-fetch-site');
        if (request.method !== 'GET' || (origin && origin !== config.origin) ||
            (fetchSite && !['same-origin', 'none'].includes(fetchSite))) fail('ACCESS_DENIED');
        limit(config, request, 'challenge');
        await stillPublished(publication);
        const { answer, token } = issueCaptcha(config, now());
        const png = await render(answer);
        const bytes = await png.arrayBuffer();
        await stillPublished(publication);
        return new Response(bytes, { headers: { ...privateHeaders, 'X-Content-Type-Options': 'nosniff',
          'Content-Type': 'image/png', 'X-Results-Challenge': token } });
      } catch (error) { return errorReply(error); }
    },
    async handle(request) {
      try {
        const { config, publication } = context(request);
        const body = await inputBody(request, config);
        const { operation } = body;
        if (!['search', 'result', 'artwork', 'reset'].includes(operation)) fail('INVALID_INPUT');
        limit(config, request, operation === 'artwork' ? 'result' : operation);
        await stillPublished(publication);
        if (operation === 'reset') {
          if (Object.keys(body).length !== 1) fail('INVALID_INPUT');
          return reply({ reset: true }, 200, { 'Set-Cookie': clearGrantCookie(config) });
        }
        if (operation === 'search') {
          const { operation: _operation, captcha, ...criteria } = body;
          const parsed = parseSearchCriteria(criteria);
          if (!parsed || (parsed.name && parsed.seat)) fail('INVALID_INPUT');
          const time = now();
          const solved = checkCaptcha(config, captcha?.token, captcha?.answer, time);
          if (solved.code) fail(solved.code);
          const replay = guards.redeem(solved.nonce, solved.expiresAt, time);
          if (replay) fail(replay);
          if (!solved.valid) fail('CAPTCHA_FAILED');
          const { matches, truncated } = await createResultsService({ env, transport }).search(parsed);
          const selections = [];
          const summaries = matches.map(({ studentRef, ...summary }) => {
            const ref = randomBytes(16).toString('hex');
            selections.push({ ref, studentRef });
            return { ...summary, ref };
          });
          await stillPublished(publication);
          const issuedAt = now();
          const cookie = summaries.length ? sealGrant(config, newGrant(selections, issuedAt), issuedAt) : clearGrantCookie(config);
          return reply({ matches: summaries, truncated }, 200, { 'Set-Cookie': cookie });
        }
        if (Object.keys(body).some(key => !['operation', 'ref', ...(operation === 'artwork' ? ['revision'] : [])].includes(key)) ||
            typeof body.ref !== 'string' || !publicRef.test(body.ref)) fail('INVALID_INPUT');
        const { grant, code } = readGrant(config, request.headers.get('cookie'), now());
        if (!grant) fail(code);
        const selected = grant.matches.find(match => match.ref === body.ref);
        if (!selected) fail('ACCESS_DENIED');
        const sample = config.dataset === 'synthetic';
        if (operation === 'artwork') {
          if (grant.selected !== body.ref) fail('ACCESS_DENIED');
          if (typeof body.revision !== 'string' || !/^[a-f0-9]{64}$/.test(body.revision)) fail('INVALID_INPUT');
          const artwork = await artworkReader({ publication, sample, env, localPreview });
          await stillPublished(publication);
          if (grant.expiresAt <= now()) fail('VERIFICATION_EXPIRED');
          if (artwork.status !== 'available' || artwork.revision !== body.revision) fail('RESULT_UNAVAILABLE');
          return new Response(new Uint8Array(artwork.bytes), { headers: { ...privateHeaders, 'Content-Type': 'image/png',
            'X-Content-Type-Options': 'nosniff' } });
        }
        const result = await createResultsService({ env, transport }).result(selected.studentRef);
        const artwork = result.status === 'declared' ? artworkMetadata(await artworkReader({ publication, sample, env, localPreview })) : { status: 'unavailable' };
        if (grant.expiresAt <= now()) fail('VERIFICATION_EXPIRED');
        await stillPublished(publication);
        return reply({ result, sample, artwork, ...(localPreview && { localPreview: true }) }, 200, { 'Set-Cookie': sealGrant(config, { ...grant, selected: body.ref }, now()) });
      } catch (error) { return errorReply(error); }
    },
  };
}
