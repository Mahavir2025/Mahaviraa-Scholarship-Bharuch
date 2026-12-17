import type { Student, Ticket } from './hall-ticket.mjs';

export function searchDemo(criteria: unknown): {
  matches: { student: Student; id: string }[];
  truncated: boolean;
};
export function demoTicket(id: string): Extract<Ticket, { sample: true }> | null;
export function demoEnabled(env?: Record<string, string | undefined>): boolean;
