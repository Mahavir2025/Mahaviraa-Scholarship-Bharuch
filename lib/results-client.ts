import type { ResultResponse, SearchResults } from './results/contracts.mjs';
import type { CaptchaAnswer } from '../components/hall-ticket/HallTicketCaptcha';

export class ResultsRequestError extends Error {
  constructor(readonly code: string, readonly retryAfter = 0) { super(code); }
}

async function request<T>(body: object, signal: AbortSignal): Promise<T> {
  const response = await fetch('/api/results', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    cache: 'no-store', credentials: 'same-origin', body: JSON.stringify(body), signal });
  const data = await response.json();
  if (!response.ok) {
    const retry = Number(response.headers.get('retry-after'));
    throw new ResultsRequestError(typeof data?.code === 'string' ? data.code : 'UNAVAILABLE',
      Number.isFinite(retry) && retry > 0 ? Math.min(300, Math.ceil(retry)) : 0);
  }
  return data as T;
}

export const resultsClient = {
  search: (mode: 'name' | 'seat', value: string, captcha: CaptchaAnswer, signal: AbortSignal) =>
    request<SearchResults>({ operation: 'search', [mode]: value, captcha }, signal),
  result: (ref: string, signal: AbortSignal) => request<ResultResponse>({ operation: 'result', ref }, signal),
  async artwork(ref: string, revision: string, signal: AbortSignal): Promise<Blob> {
    const response = await fetch('/api/results', { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operation: 'artwork', ref, revision }) });
    if (!response.ok || response.headers.get('content-type') !== 'image/png') throw new ResultsRequestError('RESULT_UNAVAILABLE');
    return response.blob();
  },
};
