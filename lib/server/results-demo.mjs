import { createHmac, timingSafeEqual } from 'node:crypto';
import { nameRank, normalizeSeatNumber } from '../hall-ticket.mjs';

const endpoint = 'https://script.google.com/macros/s/fictional-results-only/exec';
const fixtures = [
  { name: 'Mira Patel', seat: '000101', admissionStandard: '9', medium: 'English', marks: '86', scholarship: '30%', rank: '3' },
  { name: 'Mira Shah', seat: '000102', admissionStandard: '10', medium: 'Gujarati', marks: 'AB', scholarship: '', rank: '' },
  { name: 'કિરણ પટેલ', seat: '000103', admissionStandard: '11', medium: 'Gujarati', marks: '', scholarship: '', rank: '' },
  { name: 'Aarav Mehta', seat: '000104', admissionStandard: '9', medium: 'English', marks: '101', scholarship: '70%', rank: '1' },
  { name: 'Diya Desai', seat: '000105', admissionStandard: '10', medium: 'English', marks: '0', scholarship: '', rank: '' },
  { name: 'હર્ષિદ રાજેન્દ્રકુમાર કૃષ્ણમૂર્તિ વેંકટરમણ દેસાઈ', seat: '000106', admissionStandard: '11', medium: 'Gujarati', marks: '91', scholarship: '25.5', rank: '7' },
  ...Array.from({ length: 12 }, (_, index) => ({ name: `Raj Patel ${['Aarav', 'Bhavya', 'Chirag', 'Dev', 'Esha', 'Falgun',
    'Gauri', 'Harsh', 'Isha', 'Jay', 'Kavya', 'Laksh'][index]}`, seat: String(201 + index).padStart(6, '0'),
    admissionStandard: '9', medium: index % 2 ? 'Gujarati' : 'English', marks: '72', scholarship: '20', rank: '' })),
  { name: 'Mira Chandrakantbhai Venkataraman Krishnamurthy Patel', seat: '000301', admissionStandard: '11', medium: 'English', marks: '100', scholarship: '100%', rank: '1' },
];
function summary(record, signingSecret) {
  const { name, seat, admissionStandard, medium } = record;
  return { name, seat, admissionStandard, medium,
    studentRef: createHmac('sha256', signingSecret).update('fictional-results:' + JSON.stringify([name, seat, admissionStandard, medium])).digest('hex') };
}

export function resultsDemoEnabled(env = process.env) {
  return env.NODE_ENV === 'development' && env.MAHAVIRAA_RESULTS_DEMO === 'true' && !env.VERCEL;
}

export function resultsDemoOptions(request, env = process.env) {
  if (!resultsDemoEnabled(env)) return null;
  try {
    const sessionSecret = env.MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET;
    const signingSecret = env.MAHAVIRAA_RESULTS_DEMO_SIGNING_SECRET;
    const publication = env.MAHAVIRAA_RESULTS_DEMO_PUBLICATION ?? 'provisional';
    if (!['off', 'provisional', 'final'].includes(publication)) return null;
    if (![sessionSecret, signingSecret].every(value => /^[a-f0-9]{64}$/.test(value ?? '')) || sessionSecret === signingSecret ||
        [sessionSecret, signingSecret].some(value => [env.MAHAVIRAA_RESULTS_SESSION_SECRET, env.MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET,
          env.MAHAVIRAA_VERIFICATION_SESSION_SECRET, env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET].includes(value))) return null;
    const url = new URL(request.url);
    const host = request.headers.get('host') ?? url.host;
    const served = new URL(`${url.protocol}//${host}`);
    // Next may normalize request.url to localhost even when serving 127.0.0.1.
    if (served.host !== host || !['127.0.0.1', 'localhost', '[::1]'].includes(served.hostname) ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        !['http:', 'https:'].includes(url.protocol) ||
        ['forwarded', 'x-vercel-forwarded-for'].some(header => request.headers.has(header))) return null;
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor && !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(forwardedFor)) return null;
    // Next's internal request may include its own x-forwarded-host/proto headers.
    const forwardedHost = request.headers.get('x-forwarded-host');
    if (forwardedHost && forwardedHost !== host) return null;
    const config = { NODE_ENV: 'development', MAHAVIRAA_RESULTS_PUBLICATION: publication,
      MAHAVIRAA_RESULTS_DATASET: 'synthetic', MAHAVIRAA_RESULTS_ORIGIN: served.origin,
      MAHAVIRAA_RESULTS_APPS_SCRIPT_URL: endpoint, MAHAVIRAA_RESULTS_SESSION_SECRET: sessionSecret,
      MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET: signingSecret };
    return { env: config, transport: async (destination, init) => {
      if (String(destination) !== endpoint || init.method !== 'POST') throw new Error('Fictional transport only');
      const { payload, signature } = JSON.parse(init.body);
      const expected = createHmac('sha256', signingSecret).update(payload).digest('hex');
      if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
          !timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) throw new Error('Invalid fictional signature');
      const signed = JSON.parse(payload);
      if (signed.version !== 1 || signed.dataset !== 'synthetic' || (signed.operation !== 'publicationStatus' && signed.input.publication !== publication) ||
          Math.abs(Date.now() - signed.timestamp) > 90000) throw new Error('Invalid fictional request');
      const { input, operation } = signed;
      let data;
      if (operation === 'publicationStatus') data = { publication };
      else if (['search', 'searchRanked'].includes(operation)) {
        const matches = fixtures.flatMap(record => {
          const rank = input.name ? nameRank(record.name, input.name) : 0;
          if (rank === null || (input.seat && normalizeSeatNumber(record.seat) !== input.seat)) return [];
          return [{ record, rank }];
        }).sort((a, b) => a.rank - b.rank);
        data = { matches: matches.slice(0, 10).map(({ record }) => summary(record, signingSecret)), truncated: matches.length > 10 };
      } else if (operation === 'result') {
        const record = fixtures.find(entry => summary(entry, signingSecret).studentRef === input.studentRef);
        if (!record) return Response.json({ ok: false, dataset: 'synthetic', error: 'RESULT_UNAVAILABLE' });
        data = { student: summary(record, signingSecret), fields: { marks: record.marks, scholarship: record.scholarship, rank: record.rank } };
      } else throw new Error('Unsupported fictional operation');
      return Response.json({ ok: true, dataset: 'synthetic', data });
    } };
  } catch { return null; }
}
