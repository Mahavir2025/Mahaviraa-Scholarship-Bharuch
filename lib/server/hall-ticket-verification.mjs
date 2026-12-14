import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { turnstileAction } from '../hall-ticket.mjs';
import { LiveHallTicketError } from './hall-ticket-live.mjs';

export const sessionCookieName = '__Host-mahaviraa-hall-ticket';
export const sessionLifetime = 15 * 60 * 1000;
export const challengeLifetime = 5 * 60 * 1000;
const purpose = 'mahaviraa-hall-ticket-live';
const siteverify = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function verificationConfig(env) {
  try {
    const url = new URL(env.MAHAVIRAA_HALL_TICKET_ORIGIN);
    const siteKey = env.MAHAVIRAA_TURNSTILE_SITE_KEY;
    const secretKey = env.MAHAVIRAA_TURNSTILE_SECRET_KEY;
    const sessionSecret = env.MAHAVIRAA_VERIFICATION_SESSION_SECRET;
    const keyPattern = /^[A-Za-z0-9_-]{10,128}$/;
    const testKeyPattern = /^[123]x0{15,}[A-Z]{2}$/;
    if (env.MAHAVIRAA_HALL_TICKET_MODE !== 'live' || url.protocol !== 'https:' ||
        url.origin !== env.MAHAVIRAA_HALL_TICKET_ORIGIN || !['development', 'production'].includes(env.NODE_ENV) ||
        !['synthetic', 'mahaviraa'].includes(env.MAHAVIRAA_LIVE_DATASET) ||
        (env.NODE_ENV === 'production' && env.MAHAVIRAA_LIVE_DATASET !== 'mahaviraa') ||
        typeof siteKey !== 'string' || !keyPattern.test(siteKey) || testKeyPattern.test(siteKey) ||
        typeof secretKey !== 'string' || !keyPattern.test(secretKey) || testKeyPattern.test(secretKey) || secretKey === siteKey ||
        typeof sessionSecret !== 'string' || !/^[a-f0-9]{64}$/.test(sessionSecret) ||
        sessionSecret === env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET || sessionSecret === secretKey) return null;
    return {
      origin: url.origin, hostname: url.hostname, siteKey, secretKey, sessionSecret,
      scope: JSON.stringify([env.NODE_ENV, env.MAHAVIRAA_LIVE_DATASET, url.origin]),
    };
  } catch {
    return null;
  }
}

function mac(config, namespace, value) {
  return createHmac('sha256', config.sessionSecret).update(JSON.stringify([purpose, config.scope, namespace, value])).digest();
}

export function privateKey(config, namespace, value) {
  return mac(config, namespace, value).toString('hex');
}

export function issueSession(config, now) {
  const session = { version: 1, purpose, scope: config.scope, id: randomBytes(16).toString('hex'), issuedAt: now, expiresAt: now + sessionLifetime };
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  return { session, token: `${payload}.${mac(config, 'cookie', payload).toString('hex')}` };
}

export function readSession(config, cookieHeader, now) {
  const values = (cookieHeader ?? '').split(';').map(cookie => cookie.trim()).filter(cookie => cookie.startsWith(`${sessionCookieName}=`));
  if (values.length !== 1) return { code: 'VERIFICATION_REQUIRED' };
  const token = values[0].slice(sessionCookieName.length + 1);
  const match = /^([A-Za-z0-9_-]{1,1024})\.([a-f0-9]{64})$/.exec(token);
  if (!match || !timingSafeEqual(mac(config, 'cookie', match[1]), Buffer.from(match[2], 'hex'))) return { code: 'VERIFICATION_REQUIRED' };

  try {
    const session = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    if (!session || session.version !== 1 || session.purpose !== purpose || session.scope !== config.scope ||
        typeof session.id !== 'string' || !/^[a-f0-9]{32}$/.test(session.id) || !Number.isSafeInteger(session.issuedAt) ||
        session.issuedAt > now || session.expiresAt !== session.issuedAt + sessionLifetime) return { code: 'VERIFICATION_REQUIRED' };
    return session.expiresAt > now ? { session } : { code: 'VERIFICATION_EXPIRED' };
  } catch {
    return { code: 'VERIFICATION_REQUIRED' };
  }
}

export function sessionCookie(token = '') {
  const age = token ? sessionLifetime / 1000 : 0;
  return `${sessionCookieName}=${token}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Strict`;
}

export function validChallenge(token) {
  return typeof token === 'string' && token.length > 0 && token.length <= 2048 && !/[\s\u0000-\u001f\u007f]/u.test(token);
}

export async function verifyChallenge(config, token, { transport = fetch, timeoutMs = 6000, now = Date.now } = {}) {
  if (!validChallenge(token)) throw new LiveHallTicketError('CAPTCHA_FAILED');
  let result;
  try {
    const response = await transport(siteverify, {
      method: 'POST', body: new URLSearchParams({ secret: config.secretKey, response: token }),
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel();
      throw new Error();
    }
    result = await response.json();
  } catch {
    throw new LiveHallTicketError('UNAVAILABLE');
  }

  if (result?.success === false && Array.isArray(result['error-codes'])) {
    const errors = result['error-codes'];
    if (errors.includes('timeout-or-duplicate')) throw new LiveHallTicketError('CAPTCHA_EXPIRED');
    if (errors.some(code => code === 'invalid-input-response' || code === 'missing-input-response')) {
      throw new LiveHallTicketError('CAPTCHA_FAILED');
    }
  }
  if (result?.success !== true || typeof result.hostname !== 'string' || typeof result.action !== 'string' ||
      typeof result.challenge_ts !== 'string') throw new LiveHallTicketError('UNAVAILABLE');
  if (result.hostname !== config.hostname || result.action !== turnstileAction) throw new LiveHallTicketError('CAPTCHA_FAILED');
  const age = now() - Date.parse(result.challenge_ts);
  if (!Number.isFinite(age) || age < -15000) throw new LiveHallTicketError('UNAVAILABLE');
  if (age >= challengeLifetime) throw new LiveHallTicketError('CAPTCHA_EXPIRED');
}
