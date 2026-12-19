import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { resultLimit } from '../hall-ticket.mjs';

export const captchaLifetime = 120_000;
const grantLifetime = 300_000;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const publicCookie = '__Host-mahaviraa-hall-ticket-public';
const secretPattern = /^[a-f0-9]{64}$/;
const challengePattern = /^(\d{13})\.([a-f0-9]{32})\.([a-f0-9]{64})\.([a-f0-9]{64})$/;
const grantPattern = /^[A-Za-z0-9_-]{40,2400}$/;
const publicRef = /^[a-f0-9]{32}$/;

export function publicHallTicketConfig(env) {
  if (env.MAHAVIRAA_HALL_TICKET_PUBLICATION !== 'public-lookup' || env.MAHAVIRAA_LIVE_PDF_RELEASE !== 'true' ||
      env.MAHAVIRAA_HALL_TICKET_MODE !== 'live' || env.MAHAVIRAA_DEMO === 'true' ||
      !['development', 'production'].includes(env.NODE_ENV)) return null;
  const secret = env.MAHAVIRAA_VERIFICATION_SESSION_SECRET;
  if (!secretPattern.test(secret ?? '') || secret === env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET) return null;

  try {
    const url = new URL(env.MAHAVIRAA_HALL_TICKET_ORIGIN);
    const loopback = env.NODE_ENV === 'development' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.origin !== env.MAHAVIRAA_HALL_TICKET_ORIGIN || (url.protocol !== 'https:' && !loopback)) return null;
    const scope = JSON.stringify([env.NODE_ENV, url.origin, env.MAHAVIRAA_LIVE_DATASET]);
    const key = purpose => createHmac('sha256', Buffer.from(secret, 'hex')).update(JSON.stringify([scope, purpose])).digest();
    return { origin: url.origin, captchaKey: key('captcha'), grantKey: key('grant'), rateKey: key('rate'), hosted: env.VERCEL === '1' };
  } catch {
    return null;
  }
}

function answerMac(config, issued, nonce, answer) {
  return createHmac('sha256', config.captchaKey).update(['answer', issued, nonce, answer].join('.')).digest();
}

function challengeMac(config, issued, nonce, digest) {
  return createHmac('sha256', config.captchaKey).update(['challenge', issued, nonce, digest].join('.')).digest();
}

export function issueCaptcha(config, now) {
  const answer = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  const nonce = randomBytes(16).toString('hex');
  const digest = answerMac(config, now, nonce, answer).toString('hex');
  return { answer, token: [now, nonce, digest, challengeMac(config, now, nonce, digest).toString('hex')].join('.') };
}

export function checkCaptcha(config, token, value, now) {
  const parts = typeof token === 'string' && challengePattern.exec(token);
  if (!parts || typeof value !== 'string' || value.length > 20) return { code: 'CAPTCHA_FAILED' };
  const [, issued, nonce, digest, signature] = parts;
  if (!timingSafeEqual(challengeMac(config, issued, nonce, digest), Buffer.from(signature, 'hex'))) {
    return { code: 'CAPTCHA_FAILED' };
  }
  const expiresAt = Number(issued) + captchaLifetime;
  if (Number(issued) > now || expiresAt <= now) return { code: 'CAPTCHA_EXPIRED' };
  const answer = value.trim();
  const valid = /^[a-z0-9]{6}$/i.test(answer) &&
    timingSafeEqual(answerMac(config, issued, nonce, answer.toUpperCase()), Buffer.from(digest, 'hex'));
  return { nonce, expiresAt, valid };
}

function grantCookie(value, age, config) {
  return (config?.cookieName ?? publicCookie) + '=' + value + '; Max-Age=' + age + '; Path=/; Secure; HttpOnly; SameSite=Strict';
}

export function clearGrantCookie(config) {
  return grantCookie('', 0, config);
}

export function sealGrant(config, grant, now) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', config.grantKey, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(grant), 'utf8'), cipher.final()]);
  return grantCookie(Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url'), Math.max(0, Math.ceil((grant.expiresAt - now) / 1000)), config);
}

export function newGrant(matches, now) {
  return { expiresAt: now + grantLifetime, matches, selected: null };
}

export function readGrant(config, header, now) {
  const cookieName = config.cookieName ?? publicCookie;
  const cookies = (header ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(cookieName + '='));
  if (cookies.length !== 1) return { code: 'VERIFICATION_REQUIRED' };
  const token = cookies[0].slice(cookieName.length + 1);
  if (!grantPattern.test(token)) return { code: 'VERIFICATION_REQUIRED' };
  try {
    const bytes = Buffer.from(token, 'base64url');
    if (bytes.toString('base64url') !== token) return { code: 'VERIFICATION_REQUIRED' };
    const cipher = createDecipheriv('aes-256-gcm', config.grantKey, bytes.subarray(0, 12));
    cipher.setAuthTag(bytes.subarray(12, 28));
    const grant = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8'));
    if (!Number.isSafeInteger(grant.expiresAt) || grant.expiresAt > now + grantLifetime ||
        !Array.isArray(grant.matches) || grant.matches.length > resultLimit ||
        grant.matches.some(match => !publicRef.test(match.ref) || !secretPattern.test(match.studentRef)) ||
        (grant.selected !== null && !grant.matches.some(match => match.ref === grant.selected))) return { code: 'VERIFICATION_REQUIRED' };
    return grant.expiresAt > now ? { grant } : { code: 'VERIFICATION_EXPIRED' };
  } catch {
    return { code: 'VERIFICATION_REQUIRED' };
  }
}

const windowMs = 60_000;
const limits = { challenge: 45, search: 24, ticket: 30, download: 20, reset: 20 };
const capacity = 4096;

export function createPublicGuards(operationLimits = limits) {
  const rates = new Map();
  const used = new Map();
  const boundedPrune = (map, now) => {
    if (map.size < capacity) return true;
    for (const [key, value] of map) {
      if (value.expiresAt <= now) map.delete(key);
    }
    return map.size < capacity;
  };
  return {
    limit(config, request, operation, now) {
      const ip = config.hosted ? request.headers.get('x-vercel-forwarded-for') : null;
      const source = ip && isIP(ip) ? ip : 'shared-fallback';
      const key = createHmac('sha256', config.rateKey).update(operation + ':' + source).digest('hex');
      let entry = rates.get(key);
      if (!entry || entry.expiresAt <= now) {
        if (!entry && !boundedPrune(rates, now)) return 60;
        entry = { count: 0, expiresAt: now + windowMs };
        rates.set(key, entry);
      }
      if (!Number.isInteger(operationLimits[operation]) || entry.count >= operationLimits[operation]) return Math.ceil((entry.expiresAt - now) / 1000);
      entry.count++;
      return 0;
    },
    redeem(nonce, expiresAt, now) {
      const entry = used.get(nonce);
      if (entry?.expiresAt > now) return 'CAPTCHA_EXPIRED';
      if (!entry && !boundedPrune(used, now)) return 'TOO_MANY_REQUESTS';
      used.set(nonce, { expiresAt });
      return null;
    },
  };
}
