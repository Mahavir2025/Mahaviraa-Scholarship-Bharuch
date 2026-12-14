export type CurrentStandard = '8' | '9' | '10';
export type AdmissionStandard = '9' | '10' | '11';
export type Medium = 'English' | 'Gujarati';
export type Stream = 'Science' | 'Commerce';

export type Filters = {
  admissionStandard: AdmissionStandard | '';
  medium: Medium | '';
  stream: Stream | '';
};

export type Criteria = { name: string; filters: Filters };

export type Student = {
  name: string;
  currentStandard: CurrentStandard;
  admissionStandard: AdmissionStandard;
  medium: string;
  stream: Stream | null;
};

export type Match = Student & ({ kind: 'selectable'; ref: string } | { kind: 'ambiguous'; count: number });
export type SearchResult = { matches: Match[]; truncated: boolean };

export type UnavailableDownload = 'not-released' | 'pdf-unavailable' | 'service-unavailable';
type Download = { status: UnavailableDownload } | { status: 'available'; href: `/api/hall-ticket/pdf/${string}` };

export type Ticket = Student & { seat: string; centre: string; examDate: string } & (
  | { sample: true; download: { status: UnavailableDownload } }
  | { sample: false; download: Download }
);

export const transitions: readonly { currentStandard: CurrentStandard; admissionStandard: AdmissionStandard }[];
export const media: readonly Medium[];
export const streams: readonly Stream[];
export const emptyFilters: Filters;
export const maxNameLength: number;
export const resultLimit: number;
export const turnstileAction: 'mahaviraa_hall_ticket';
export function normalizeStudentName(value: string): string;
export function validStudentName(value: unknown): value is string;
export function validFilters(value: unknown): value is Filters;
