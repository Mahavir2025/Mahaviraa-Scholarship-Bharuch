export const maximumMarks: 100;
export const pendingLabel: 'To Be Declared';
export const resultLimit: 10;
export type Publication = 'off' | 'provisional' | 'final';
export type Student = { name: string; admissionStandard: '9' | '10' | '11'; seat: string; medium?: string };
export type Selection = Student & { ref: string };
export type SearchResults = { matches: Selection[]; truncated: boolean };
export type DeclaredResult = Student & {
  status: 'declared'; marks: number; maximum: 100; scholarship: string | null; rank: number | null;
};
export type StudentResult = DeclaredResult | (Student & { status: 'pending' | 'absent' | 'office-review' });
export type PublishedResult = StudentResult & { publication: Exclude<Publication, 'off'> };
export type Artwork = { status: 'available'; publication: 'provisional' | 'final'; sample: boolean; localPreview?: boolean;
  revision: string; width: 1414; height: 2000 } | { status: 'unavailable' | 'unapproved' };
export type ResultResponse = { result: PublishedResult; sample: boolean; artwork: Artwork; localPreview?: boolean };
