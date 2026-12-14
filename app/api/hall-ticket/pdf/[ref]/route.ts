import { unavailableHallTicket } from '../../../../../lib/server/hall-ticket-portal.mjs';
import { liveHallTicketPortal } from '../../../../../lib/server/hall-ticket-runtime';

export async function POST(request: Request, { params }: { params: Promise<{ ref: string }> }) {
  const portal = liveHallTicketPortal();
  if (!portal) return unavailableHallTicket();
  return portal.handle(request, (await params).ref);
}
