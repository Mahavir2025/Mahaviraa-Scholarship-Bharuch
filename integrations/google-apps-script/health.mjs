import { createLiveHallTicketService, LiveHallTicketError } from '../../lib/server/hall-ticket-live.mjs';

try {
  console.log(JSON.stringify(await createLiveHallTicketService().health(), null, 2));
} catch (error) {
  const code = error instanceof LiveHallTicketError ? error.code : 'UNAVAILABLE';
  console.error(`Mahaviraa health check failed (${code}). See docs/phase-03b-production-setup.md.`);
  process.exitCode = 1;
}
