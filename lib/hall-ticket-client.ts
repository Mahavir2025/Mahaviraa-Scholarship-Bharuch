import type { Criteria, SearchResult, Ticket } from './hall-ticket.mjs';

type CaptchaProof = { token: string; answer: string };
type Operation = { operation: 'verify' }
  | ({ operation: 'search'; proof?: string; captcha?: CaptchaProof } & Criteria)
  | { operation: 'ticket'; proof?: string; ref: string }
  | { operation: 'reset' };

export type PdfLinks = { download: string; preview: string; viewer: string };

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
  verify: (signal: AbortSignal) => request<{ proof?: string; verified?: true }>({ operation: 'verify' }, signal),
  search: (criteria: Criteria, proof: string | undefined, signal: AbortSignal, captcha?: CaptchaProof) =>
    request<SearchResult>({ operation: 'search', ...criteria, proof, captcha }, signal),
  ticket: (ref: string, proof: string | undefined, signal: AbortSignal) =>
    request<{ ticket: Ticket }>({ operation: 'ticket', ref, proof }, signal),
  async pdfLinks(href: string, signal: AbortSignal): Promise<PdfLinks> {
    if (!/^\/api\/hall-ticket\/pdf\/[a-f0-9]{32}$/.test(href)) throw new HallTicketRequestError('PDF_UNAVAILABLE');
    const { destination } = await request<{ destination: string }>({}, signal, href);
    const url = new URL(destination);
    const id = url.searchParams.get('id');
    const resourceKey = url.searchParams.get('resourcekey');
    if (url.origin !== 'https://drive.google.com' || url.pathname !== '/uc' || url.username || url.password || url.hash ||
        url.searchParams.get('export') !== 'download' || !id || !/^[A-Za-z0-9_-]{10,128}$/.test(id) ||
        (resourceKey !== null && !/^[A-Za-z0-9_-]{1,256}$/.test(resourceKey)) ||
        url.searchParams.size !== (resourceKey === null ? 2 : 3)) {
      throw new HallTicketRequestError('PDF_UNAVAILABLE');
    }
    const preview = new URL('/file/d/' + id + '/view', url.origin);
    if (resourceKey !== null) preview.searchParams.set('resourcekey', resourceKey);
    const viewer = new URL(preview);
    viewer.pathname = '/file/d/' + id + '/preview';
    return { download: url.href, preview: preview.href, viewer: viewer.href };
  },
};
