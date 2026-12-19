export const examIso: '2026-12-20';

export type ExamPhase = 'PRE_EXAM' | 'EXAM_DAY' | 'EXAM_DATE_PASSED' | 'EXAM_COMPLETED';
export type ReleaseGate = 'open' | 'pending' | 'invalid' | 'closed';
export type ResultView = { status: 'coming-soon' | 'unavailable' } |
  { status: 'published'; publication: 'provisional' | 'final'; href: '/results'; label: 'Check Result' };
export type ServiceActions = { primary: 'results' | 'hall-ticket' | 'answer-keys' | 'preparation-kit' | null;
  showHallTicket: boolean; results?: ResultView | null };

export type ExamSchedule = {
  endsAt: number | null;
  answerKeys: { at: number | null; invalid: boolean };
  clarification: { opensAt: number | null; closesAt: number | null; invalid: boolean };
  results: { date?: string; enabled?: boolean; resource?: { kind: 'drive-folder' | 'pdf'; url: string } };
};

export const examDate: Readonly<{ iso: string; label: string; weekday: string; zone: string }>;
export function istDateStart(value: unknown): number | null;
export function parseTimestamp(value: unknown): number | null;
export function formatIstDate(date: string): string;
export function readExamSchedule(raw?: string): ExamSchedule;
export function resolveExamLifecycle(schedule: ExamSchedule, now: number): {
  phase: ExamPhase;
  keysGate: Exclude<ReleaseGate, 'closed'>;
  clarificationGate: ReleaseGate;
  nextBoundary: number | null;
};
export function serviceActions(phase: ExamPhase, answerKeysStatus: string, hallTicketAvailable: boolean, preparationKitAvailable?: boolean, results?: ResultView | null): ServiceActions;
