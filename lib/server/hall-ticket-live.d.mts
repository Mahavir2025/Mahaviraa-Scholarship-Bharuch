import type { Criteria, SearchFields, SearchFilters, Student } from '../hall-ticket.mjs';

export type LiveDataset = 'synthetic' | 'mahaviraa';
type StudentRecord = Student & { studentRef: string };
type Document = { status: 'not-released' | 'pdf-unavailable' } | { status: 'available'; downloadUrl: string };

type Access<Session> = { session: Session } & (
  | { operation: 'search'; input: SearchFields & SearchFilters }
  | { operation: 'student' | 'ticket'; input: { studentRef: string } }
);
type Decision = boolean | Promise<boolean>;
export type LivePolicy<Context, Session extends object> = {
  validateSession(context: Context): Session | null | Promise<Session | null>;
  rateLimit(access: Access<Session>): Decision;
  authorize(access: Access<Session>): Decision;
  isSelectedRegistration(access: Extract<Access<Session>, { input: { studentRef: string } }>): Decision;
  approveDownload?(access: Extract<Access<Session>, { input: { studentRef: string } }>): Decision;
};

export class LiveHallTicketError extends Error {
  readonly code: string;
  constructor(code: string);
}

export function signedRequest(secret: string, dataset: LiveDataset, operation: 'health' | 'search' | 'searchRanked' | 'student' | 'ticket',
  input: object, options?: { timestamp?: number; nonce?: string }): { payload: string; signature: string };

export function createLiveHallTicketService<Context = unknown, Session extends object = Record<string, unknown>>(options?: {
  env?: Record<string, string | undefined>;
  transport?: typeof fetch;
  timeoutMs?: number;
  policy?: LivePolicy<Context, Session>;
}): {
  health(): Promise<{
    dataset: LiveDataset; headersValid: true; released: boolean; totalRows: number;
    usableRows: number; invalidRows: number; duplicateSeatNumbers: number; validPdfReferences: number;
  }>;
  search(criteria: Criteria, context: Context): Promise<{ matches: StudentRecord[]; truncated: boolean }>;
  student(studentRef: string, context: Context): Promise<StudentRecord>;
  ticket(studentRef: string, context: Context): Promise<{
    student: StudentRecord; venue: string; classroom: string;
    generation: 'unknown' | 'generated' | 'pending'; document: Document;
  }>;
};
