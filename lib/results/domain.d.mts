import type { Student, StudentResult } from './contracts.mjs';
export function normalizeText(value: string): string;
export function resultFromFields(student: Student, fields: { marks: string; scholarship: string; rank: string }, publication?: 'provisional' | 'final'): StudentResult;
