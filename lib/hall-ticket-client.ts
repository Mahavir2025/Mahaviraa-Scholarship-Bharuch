import type { Criteria, SearchResult, Ticket } from './hall-ticket.mjs';

type Operation = { operation: 'verify'; token?: string }
  | ({ operation: 'search'; proof?: string } & Criteria)
  | { operation: 'ticket'; proof?: string; ref: string }
  | { operation: 'reset' };

export class HallTicketRequestError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function request<T>(body: Operation | Record<string, never>, signal: AbortSignal, endpoint = '/api/hall-ticket'): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal,
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new HallTicketRequestError(typeof result?.code === 'string' ? result.code : 'UNAVAILABLE');
  return result as T;
}

export const hallTicketClient = {
  verify: (token: string | undefined, signal: AbortSignal) => request<{ proof?: string; verified?: true }>({ operation: 'verify', token }, signal),
  search: (criteria: Criteria, proof: string | undefined, signal: AbortSignal) =>
    request<SearchResult>({ operation: 'search', ...criteria, proof }, signal),
  ticket: (ref: string, proof: string | undefined, signal: AbortSignal) =>
    request<{ ticket: Ticket }>({ operation: 'ticket', ref, proof }, signal),
  reset: (signal: AbortSignal) => request<{ reset: true }>({ operation: 'reset' }, signal),
  async download(href: string, signal: AbortSignal) {
    if (!/^\/api\/hall-ticket\/pdf\/[a-f0-9]{32}$/.test(href)) throw new HallTicketRequestError('PDF_UNAVAILABLE');
    const { destination } = await request<{ destination: string }>({}, signal, href);
    const url = new URL(destination);
    if (url.origin !== 'https://drive.google.com' || url.pathname !== '/uc' || url.username || url.password) {
      throw new HallTicketRequestError('PDF_UNAVAILABLE');
    }
    return url.href;
  },
};
