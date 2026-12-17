export type CurrentStandard = '8' | '9' | '10';
export type AdmissionStandard = '9' | '10' | '11';
export type Criteria = { name?: string; seat?: string };
export type SearchFields = Required<Criteria>;

export type Student = {
  name: string;
  seat: string;
  currentStandard: CurrentStandard;
  admissionStandard: AdmissionStandard;
  medium: string;
};

export type Match = Student & { ref: string };
export type SearchResult = { matches: Match[]; truncated: boolean };

export type UnavailableDownload = 'not-released' | 'pdf-unavailable' | 'service-unavailable';
type Download = { status: UnavailableDownload } | { status: 'available'; href: `/api/hall-ticket/pdf/${string}` };

export type Ticket = Student & { classroom: string; venue: string; examDate: string } & (
  | { sample: true; download: { status: UnavailableDownload } }
  | { sample: false; download: Download }
);

export const maxNameLength: number;
export const maxSeatLength: number;
export const resultLimit: number;
export function normalizeStudentName(value: string): string;
export function validStudentName(value: unknown): value is string;
export function normalizeSeatNumber(value: string): string;
export function validSeatNumber(value: unknown): value is string;
export function parseSearchCriteria(value: unknown): SearchFields | null;
