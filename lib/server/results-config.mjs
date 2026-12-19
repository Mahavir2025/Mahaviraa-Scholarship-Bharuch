import { createHmac } from 'node:crypto';

export class ResultsError extends Error {
  constructor(code = 'UNAVAILABLE', retryAfter) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function resultsPublication(env = process.env) {
  // Production uses final permanently to read all supplied fields. Provisional is a legacy withholding contract.
  return ['provisional', 'final'].includes(env.MAHAVIRAA_RESULTS_PUBLICATION) ? env.MAHAVIRAA_RESULTS_PUBLICATION : 'off';
}

export function resultsAvailability(env = process.env, host) {
  const publication = resultsPublication(env);
  if (publication === 'off') return { status: 'closed' };
  try {
    const config = resultsConfig(env);
    if (host !== undefined && host !== new URL(config.origin).host) return { status: 'unavailable' };
    return { status: 'published', publication };
  } catch { return { status: 'unavailable' }; }
}

export function resultsConfig(env = process.env) {
  const secret = env.MAHAVIRAA_RESULTS_SESSION_SECRET;
  const signingSecret = env.MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET;
  const dataset = env.MAHAVIRAA_RESULTS_DATASET;
  const pattern = /^[a-f0-9]{64}$/;
  if (!['development', 'production', 'test'].includes(env.NODE_ENV) ||
      !['synthetic', 'mahaviraa'].includes(dataset) || (env.NODE_ENV === 'production' && dataset !== 'mahaviraa') ||
      !pattern.test(secret ?? '') || !pattern.test(signingSecret ?? '') || secret === signingSecret ||
      [secret, signingSecret].some(value => [env.MAHAVIRAA_VERIFICATION_SESSION_SECRET, env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET,
        env.MAHAVIRAA_LOCAL_OPERATOR_SECRET].includes(value))) throw new ResultsError();
  try {
    const origin = new URL(env.MAHAVIRAA_RESULTS_ORIGIN);
    const loopback = env.NODE_ENV !== 'production' && origin.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
    const endpoint = new URL(env.MAHAVIRAA_RESULTS_APPS_SCRIPT_URL);
    if (origin.origin !== env.MAHAVIRAA_RESULTS_ORIGIN || (origin.protocol !== 'https:' && !loopback) ||
        endpoint.origin !== 'https://script.google.com' || endpoint.username || endpoint.password ||
        !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname) || endpoint.search || endpoint.hash) throw new Error();
    const publication = resultsPublication(env);
    const scope = JSON.stringify(['mahaviraa-results-v1', env.NODE_ENV, origin.origin, dataset, publication]);
    const key = purpose => createHmac('sha256', Buffer.from(secret, 'hex')).update(JSON.stringify([scope, purpose])).digest();
    return { origin: origin.origin, endpoint, dataset, signingSecret, publication,
      captchaKey: key('captcha'), grantKey: key('grant'), rateKey: key('rate'),
      cookieName: '__Host-mahaviraa-results-public', hosted: env.VERCEL === '1' };
  } catch {
    throw new ResultsError();
  }
}
