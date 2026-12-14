import { randomUUID } from 'node:crypto';
import { demoEnabled, demoTicket, searchDemo } from './demo.mjs';
import { validFilters, validStudentName } from './hall-ticket.mjs';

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
      if (!validStudentName(body.name) || !validFilters(body.filters)) return reply({ code: 'INVALID_INPUT' }, 400);

      const result = searchDemo(body.name, body.filters);
      session.matches.clear();
      const matches = result.matches.map(({ student, ids }) => {
        if (ids.length > 1) return { ...student, kind: 'ambiguous', count: ids.length };
        const ref = randomUUID();
        session.matches.set(ref, ids[0]);
        return { ...student, kind: 'selectable', ref };
      });
      return reply({ matches, truncated: result.truncated });
    }

    const id = session.matches.get(body.ref);
    const ticket = id ? demoTicket(id) : null;
    return ticket ? reply({ ticket }) : reply({ code: 'TICKET_UNAVAILABLE' }, 404);
  };
}
