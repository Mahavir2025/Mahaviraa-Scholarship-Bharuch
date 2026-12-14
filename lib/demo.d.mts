import type { Filters, Student, Ticket } from './hall-ticket.mjs';

export function searchDemo(name: unknown, filters?: Filters): {
  matches: { student: Student; ids: string[] }[];
  truncated: boolean;
};
export function demoTicket(id: string): Extract<Ticket, { sample: true }> | null;
export function demoEnabled(env?: Record<string, string | undefined>): boolean;
