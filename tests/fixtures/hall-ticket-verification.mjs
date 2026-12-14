import assert from 'node:assert/strict';
import { turnstileAction } from '../../lib/hall-ticket.mjs';
import { createLiveHallTicketPortal } from '../../lib/server/hall-ticket-portal.mjs';
import { liveEnv, scriptFixture } from './apps-script.mjs';

export const origin = 'https://mahaviraa.example.invalid';
export const phaseEnv = {
  ...liveEnv,
  MAHAVIRAA_HALL_TICKET_ORIGIN: origin,
  MAHAVIRAA_TURNSTILE_SITE_KEY: 'offline-widget-site-key',
  MAHAVIRAA_TURNSTILE_SECRET_KEY: 'offline-widget-secret-key',
  MAHAVIRAA_VERIFICATION_SESSION_SECRET: 'b2'.repeat(32),
};

function memoryFixture(now) {
  const states = new Map();
  const counters = new Map();
  const nonces = new Map();
  const get = key => {
    const state = states.get(key);
    return state && state.expiresAt > now() ? state : null;
  };
  return {
    async get(key) { return get(key); },
    async compareAndSet(key, revision, state) {
      if ((get(key)?.revision ?? null) !== revision) return false;
      if (state) states.set(key, state);
      else states.delete(key);
      return true;
    },
    async consume(key, limit, seconds) {
      let value = counters.get(key);
      if (!value || value.expiry <= now()) value = { expiry: now() + seconds * 1000, count: 0 };
      if (value.count >= limit) return Math.ceil((value.expiry - now()) / 1000);
      value.count++;
      counters.set(key, value);
      return 0;
    },
    async claim(key, seconds) {
      if ((nonces.get(key) ?? 0) > now()) return false;
      nonces.set(key, now() + seconds * 1000);
      return true;
    },
  };
}

export function verificationFixture({ settings = {}, decisions, siteverify, siteverifyTimeout, storeOverrides, released = false, source = () => 'trusted-fixture-network' } = {}) {
  let clock = new Date('2026-12-12T04:00:00Z').valueOf();
  const now = () => clock;
  const env = { ...phaseEnv, ...settings };
  const store = { ...memoryFixture(now), ...storeOverrides };
  const upstream = scriptFixture({ properties: { MAHAVIRAA_RELEASE_ENABLED: String(released), MAHAVIRAA_DATASET: env.MAHAVIRAA_LIVE_DATASET } });
  const challenges = [];
  const validResponse = () => ({ success: true, hostname: new URL(origin).hostname, action: turnstileAction, challenge_ts: new Date(now()).toISOString() });

  const portal = createLiveHallTicketPortal({
    env, store, now, trustedSource: source, transport: upstream.transport,
    access: { allowSearch: () => true, allowRecord: () => true, allowDownload: () => true, ...decisions },
    siteverifyOptions: {
      timeoutMs: siteverifyTimeout,
      transport: async (url, init) => {
        assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
        assert.equal(init.method, 'POST');
        assert.equal(init.redirect, 'error');
        assert.equal(init.body.get('secret'), env.MAHAVIRAA_TURNSTILE_SECRET_KEY);
        const token = init.body.get('response');
        challenges.push(token);
        return siteverify ? siteverify(validResponse(), init.signal) : Response.json(validResponse());
      },
    },
  });

  async function call(body, { cookie, requestOrigin = origin, ref, headers = {} } = {}) {
    assert.ok(portal);
    const url = `${origin}/api/hall-ticket${ref === undefined ? '' : `/pdf/${ref}`}`;
    const request = new Request(url, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', origin: requestOrigin, ...(cookie && { cookie }), ...headers },
    });
    const response = await portal.handle(request, ref);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return { status: response.status, data: await response.json(), headers: response.headers };
  }

  async function verify(token = 'synthetic-challenge') {
    const result = await call({ operation: 'verify', token });
    assert.equal(result.status, 200);
    return result.headers.get('set-cookie').split(';')[0];
  }

  return { env, now, portal, call, verify, upstream, store, challenges, advance: milliseconds => { clock += milliseconds; } };
}
