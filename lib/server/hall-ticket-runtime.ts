import { createLiveHallTicketPortal, type HallTicketDeploymentBindings } from './hall-ticket-portal.mjs';

// Install the approved access policy, trusted network identity and durable store together.
const deployment: HallTicketDeploymentBindings = {};

export function liveHallTicketPortal() {
  try {
    return createLiveHallTicketPortal(deployment);
  } catch {
    return null;
  }
}
