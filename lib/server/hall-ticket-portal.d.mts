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

export function createLocalHallTicketPortal(options?: {
  env?: Record<string, string | undefined>;
  store?: HallTicketStateStore;
  transport?: typeof fetch;
  now?: () => number;
}): { handle(request: Request, pdfRef?: string): Promise<Response> } | null;

export function approvedDriveDestination(value: unknown): string | null;
export function unavailableHallTicket(): Response;
