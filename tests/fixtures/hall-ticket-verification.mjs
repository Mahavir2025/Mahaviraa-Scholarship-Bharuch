import assert from 'node:assert/strict';
import { createPublicHallTicketPortal } from '../../lib/server/hall-ticket-public.mjs';
import { createPublicGuards } from '../../lib/server/hall-ticket-public-security.mjs';
import { liveEnv, scriptFixture } from './apps-script.mjs';

export const origin = 'https://mahaviraa.example.invalid';
export const phaseEnv = {
  ...liveEnv,
  MAHAVIRAA_DEMO: 'false',
  MAHAVIRAA_HALL_TICKET_ORIGIN: origin,
  MAHAVIRAA_HALL_TICKET_PUBLICATION: 'public-lookup',
  MAHAVIRAA_LIVE_PDF_RELEASE: 'true',
  MAHAVIRAA_VERIFICATION_SESSION_SECRET: 'b2'.repeat(32),
};

export function verificationFixture({ settings = {}, released = false, rows, transport, guards = createPublicGuards() } = {}) {
  let clock = new Date('2026-12-12T04:00:00Z').valueOf();
  const now = () => clock;
  const env = { ...phaseEnv, ...settings };
  const upstream = scriptFixture({ rows, properties: { MAHAVIRAA_RELEASE_ENABLED: String(released), MAHAVIRAA_DATASET: env.MAHAVIRAA_LIVE_DATASET } });
  const portal = createPublicHallTicketPortal({ env, transport: transport ?? upstream.transport, guards, now });
  const endpoint = origin + '/api/hall-ticket';

  async function challenge({ requestOrigin = origin, url = endpoint + '/challenge', headers = {} } = {}) {
    assert.ok(portal);
    let answer;
    const response = await portal.challenge(new Request(url, { headers: { origin: requestOrigin, ...headers } }), value => {
      answer = value;
      return new Response(new Uint8Array([137, 80, 78, 71]));
    });
    assert.match(response.headers.get('cache-control'), /no-store/);
    return { response, answer, token: response.headers.get('x-hall-ticket-challenge') };
  }

  async function call(body, { cookie, requestOrigin = origin, ref, headers = {} } = {}) {
    assert.ok(portal);
    const request = new Request(endpoint + (ref === undefined ? '' : '/pdf/' + ref), {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', origin: requestOrigin, ...(cookie && { cookie }), ...headers },
    });
    const response = await portal.handle(request, ref);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const setCookie = response.headers.get('set-cookie');
    return { status: response.status, data: await response.json(), headers: response.headers, cookie: setCookie?.split(';')[0] };
  }

  async function search(criteria, options) {
    const { token, answer } = await challenge();
    return call({ operation: 'search', ...criteria, captcha: { token, answer } }, options);
  }
  return { env, now, portal, call, search, challenge, upstream, advance: milliseconds => { clock += milliseconds; } };
}
