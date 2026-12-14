import type { LiveCriteria, LiveFilters } from './hall-ticket-live.mjs';

export type VerificationSession = Readonly<{ id: string; issuedAt: number; expiresAt: number }>;
type Selection = Readonly<{ ref: string; studentRef: string }>;
type SessionState = Readonly<{
  revision: string;
  expiresAt: number;
  matches: readonly Selection[];
  selected: Selection | null;
}>;

export interface HallTicketStateStore {
  get(key: string): Promise<SessionState | null>;
  /** Atomically replace or delete a matching revision, using expiresAt as the durable TTL. Null expects an absent key. */
  compareAndSet(key: string, revision: string | null, state: SessionState | null): Promise<boolean>;
  /** Atomically consume one slot and return zero, or return the whole seconds until retry. */
  consume(key: string, limit: number, windowSeconds: number): Promise<number>;
  /** Atomically reserve a key through the TTL. Return false only when already reserved. */
  claim(key: string, ttlSeconds: number): Promise<boolean>;
}

type Viewer = { request: Request; session: VerificationSession };
type RecordAccess = Viewer & { studentRef: string };
type Decision = boolean | Promise<boolean>;
export interface HallTicketAccessPolicy {
  allowSearch(viewer: Viewer & ({ operation: 'options'; input: LiveFilters } | { operation: 'search'; input: LiveCriteria })): Decision;
  allowRecord(viewer: RecordAccess): Decision;
  allowDownload(viewer: RecordAccess): Decision;
}

export type HallTicketDeploymentBindings = {
  store?: HallTicketStateStore;
  access?: HallTicketAccessPolicy;
  trustedSource?: (request: Request) => string | null | Promise<string | null>;
};

export function createLiveHallTicketPortal(options?: HallTicketDeploymentBindings & {
  env?: Record<string, string | undefined>;
  transport?: typeof fetch;
  siteverifyOptions?: { transport?: typeof fetch; timeoutMs?: number };
  now?: () => number;
}): { siteKey: string; handle(request: Request, pdfRef?: string): Promise<Response> } | null;

export function approvedDriveDestination(value: unknown): string | null;
export function unavailableHallTicket(): Response;
