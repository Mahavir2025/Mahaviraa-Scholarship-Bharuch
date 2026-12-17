import { randomUUID } from 'node:crypto';
import { demoEnabled, demoTicket, searchDemo } from './demo.mjs';
import { parseSearchCriteria } from './hall-ticket.mjs';

const verificationLifetime = 5 * 60 * 1000;
const maximumSessions = 128;

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function createDemoHallTicketHandler({ env = process.env, now = Date.now } = {}) {
  // This in-memory session is only for the local demonstration.
  const sessions = new Map();

  return async function handle(request) {
    if (!demoEnabled(env)) return reply({ code: 'UNAVAILABLE' }, 503);

    let body;
    try {
      body = await request.json();
    } catch {
      return reply({ code: 'INVALID_INPUT' }, 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({ code: 'INVALID_INPUT' }, 400);

    if (body.operation === 'verify') {
      if (sessions.size >= maximumSessions) sessions.delete(sessions.keys().next().value);
      const proof = randomUUID();
      sessions.set(proof, { expiresAt: now() + verificationLifetime, matches: new Map() });
      return reply({ proof });
    }

    if (body.operation !== 'search' && body.operation !== 'ticket') return reply({ code: 'INVALID_INPUT' }, 400);
    const session = sessions.get(body.proof);
    if (!session) return reply({ code: 'VERIFICATION_REQUIRED' }, 403);
    if (now() >= session.expiresAt) {
      sessions.delete(body.proof);
      return reply({ code: 'VERIFICATION_EXPIRED' }, 403);
    }

    if (body.operation === 'search') {
      const { operation, proof, ...criteria } = body;
      if (!parseSearchCriteria(criteria)) return reply({ code: 'INVALID_INPUT' }, 400);

      const result = searchDemo(criteria);
      session.matches.clear();
      const matches = result.matches.map(({ student, id }) => {
        const ref = randomUUID();
        session.matches.set(ref, id);
        return { ...student, ref };
      });
      return reply({ matches, truncated: result.truncated });
    }

    const id = session.matches.get(body.ref);
    const ticket = id ? demoTicket(id) : null;
    return ticket ? reply({ ticket }) : reply({ code: 'TICKET_UNAVAILABLE' }, 404);
  };
}
