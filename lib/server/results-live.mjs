import { nameRank, normalizeSeatNumber, normalizeStudentName, parseSearchCriteria, validSeatNumber } from '../hall-ticket.mjs';
import { resultLimit } from '../results/contracts.mjs';
import { resultFromFields } from '../results/domain.mjs';
import { signedRequest } from './hall-ticket-live.mjs';
import { ResultsError, resultsConfig, resultsPublication } from './results-config.mjs';

const reference = /^[a-f0-9]{64}$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = () => { throw new ResultsError(); };

function text(value, max = 160, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f]/u.test(value) || (!allowEmpty && !value.trim())) fail();
  return value;
}

function student(value) {
  if (!object(value) || !reference.test(value.studentRef) || !validSeatNumber(value.seat) ||
      !['9', '10', '11'].includes(value.admissionStandard)) fail();
  return { name: text(value.name), admissionStandard: value.admissionStandard, seat: value.seat,
    ...(value.medium !== undefined && { medium: text(value.medium, 120) }) };
}

async function readJson(response) {
  if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') || !response.body) fail();
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) { await reader.cancel(); fail(); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { reader.releaseLock(); }
}

export function createResultsService({ env = process.env, transport = fetch, timeoutMs = 10000 } = {}) {
  const config = resultsConfig(env);
  function published() {
    const publication = resultsPublication(env);
    if (publication === 'off') throw new ResultsError('UNPUBLISHED');
    if (publication !== config.publication) throw new ResultsError('VERIFICATION_EXPIRED');
    return publication;
  }
  async function upstream(operation, input) {
    const publication = ['health', 'publicationStatus'].includes(operation) ? null : published();
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      const body = JSON.stringify(signedRequest(config.signingSecret, config.dataset, operation, publication ? { ...input, publication } : input));
      let response = await transport(config.endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, redirect: 'manual', cache: 'no-store', signal,
      });
      if ([301, 302, 303].includes(response.status)) {
        const destination = new URL(response.headers.get('location'));
        await response.body?.cancel();
        if (destination.origin !== 'https://script.googleusercontent.com' || destination.username || destination.password || destination.hash) fail();
        response = await transport(destination, { method: 'GET', redirect: 'error', cache: 'no-store', signal });
      }
      const envelope = await readJson(response);
      if (!['health', 'publicationStatus'].includes(operation)) published();
      if (envelope?.ok === false && envelope.dataset === config.dataset &&
          ['UNPUBLISHED', 'RESULT_UNAVAILABLE', 'TOO_MANY_REQUESTS'].includes(envelope.error)) {
        throw new ResultsError(envelope.error, envelope.error === 'TOO_MANY_REQUESTS' ? 60 : undefined);
      }
      if (envelope?.ok !== true || envelope.dataset !== config.dataset || !object(envelope.data)) fail();
      return envelope.data;
    } catch (error) {
      if (error instanceof ResultsError) throw error;
      throw new ResultsError();
    }
  }
  return {
    publicationStatus: async () => {
      const data = await upstream('publicationStatus', {});
      if (Object.keys(data).length !== 1 || !['off', 'provisional', 'final'].includes(data.publication)) fail();
      return data.publication;
    },
    health: async () => {
      const data = await upstream('health', {});
      if (data.headersValid !== true) fail();
      return { dataset: config.dataset, headersValid: true };
    },
    search: async criteria => {
      const input = parseSearchCriteria(criteria);
      if (!input || (input.name && input.seat)) throw new ResultsError('INVALID_INPUT');
      const data = await upstream(input.name ? 'searchRanked' : 'search', input);
      const maximum = input.seat ? 1 : resultLimit;
      if (!Array.isArray(data.matches) || data.matches.length > maximum || typeof data.truncated !== 'boolean' ||
          (data.truncated && (input.seat || data.matches.length !== resultLimit))) fail();
      const seats = new Set();
      const refs = new Set();
      let previousRank = 0;
      const matches = data.matches.map(value => {
        const summary = student(value);
        const seat = normalizeSeatNumber(summary.seat);
        const rank = input.name ? nameRank(summary.name, input.name) : 0;
        if (seats.has(seat) || refs.has(value.studentRef) || rank === null || rank < previousRank ||
            (input.seat && input.seat !== seat) ||
            (input.admissionStandard && input.admissionStandard !== summary.admissionStandard) ||
            (input.medium && normalizeStudentName(summary.medium ?? '') !== input.medium)) fail();
        previousRank = rank;
        seats.add(seat); refs.add(value.studentRef);
        return { ...summary, studentRef: value.studentRef };
      });
      return { matches, truncated: data.truncated };
    },
    result: async studentRef => {
      if (typeof studentRef !== 'string' || !reference.test(studentRef)) throw new ResultsError('INVALID_INPUT');
      const data = await upstream('result', { studentRef });
      const summary = student(data.student);
      if (data.student.studentRef !== studentRef || !object(data.fields)) fail();
      const fields = Object.fromEntries(['marks', 'scholarship', 'rank'].map(key => [key, text(data.fields[key], 240, true)]));
      const publication = published();
      return { ...resultFromFields(summary, fields, publication), publication };
    },
  };
}
