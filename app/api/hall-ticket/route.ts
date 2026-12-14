import { createDemoHallTicketHandler } from '../../../lib/hall-ticket-demo-api.mjs';
import { demoEnabled } from '../../../lib/demo.mjs';
import { unavailableHallTicket } from '../../../lib/server/hall-ticket-portal.mjs';
import { liveHallTicketPortal } from '../../../lib/server/hall-ticket-runtime';

const demo = createDemoHallTicketHandler();

export function POST(request: Request) {
  if (demoEnabled()) return demo(request);
  return liveHallTicketPortal()?.handle(request) ?? unavailableHallTicket();
}
