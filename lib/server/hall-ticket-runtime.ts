import { createPublicHallTicketPortal } from './hall-ticket-public.mjs';

export function liveHallTicketPortal() {
  try {
    return createPublicHallTicketPortal();
  } catch {
    return null;
  }
}
