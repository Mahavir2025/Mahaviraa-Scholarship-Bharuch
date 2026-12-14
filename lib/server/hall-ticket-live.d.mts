import type { AdmissionStandard, CurrentStandard, Stream } from '../hall-ticket.mjs';

export type LiveDataset = 'synthetic' | 'mahaviraa';
export type LiveFilters = {
  admissionStandard?: AdmissionStandard | '';
  medium?: string;
  stream?: Stream | '';
  board?: string;
  centre?: string;
};
export type LiveCriteria = { name: string; filters: LiveFilters };
type Student = { name: string; currentStandard: CurrentStandard; admissionStandard: AdmissionStandard; medium: string; stream: Stream | null };
type StudentRecord = Student & { studentRef: string };
type Match = (StudentRecord & { kind: 'selectable' }) | (Student & { kind: 'ambiguous'; count: number });
type Document = { status: 'not-released' | 'pdf-unavailable' } | { status: 'available'; downloadUrl: string };

type Access<Session> = { session: Session } & (
  | { operation: 'options'; input: LiveFilters }
  | { operation: 'search'; input: LiveCriteria }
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

export function signedRequest(secret: string, dataset: LiveDataset, operation: 'health' | 'options' | 'search' | 'student' | 'ticket',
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
  options(filters: LiveFilters, context: Context): Promise<{
    standards: string[]; mediums: string[]; streams: string[]; boards: string[]; centres: string[];
  }>;
  search(criteria: LiveCriteria, context: Context): Promise<{ matches: Match[]; truncated: boolean }>;
  student(studentRef: string, context: Context): Promise<StudentRecord>;
  ticket(studentRef: string, context: Context): Promise<{
    student: StudentRecord; seat: string; examCentre: string; examClass: string;
    generation: 'unknown' | 'generated' | 'pending'; document: Document;
  }>;
};
