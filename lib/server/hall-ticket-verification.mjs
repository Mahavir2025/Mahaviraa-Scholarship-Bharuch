import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const sessionCookieName = '__Host-mahaviraa-hall-ticket';
export const sessionLifetime = 15 * 60 * 1000;
const purpose = 'mahaviraa-hall-ticket-live';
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
