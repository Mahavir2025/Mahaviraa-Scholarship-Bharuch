import type { Publication, StudentResult } from './contracts.mjs';
export function formatStandard(standard: string): string;
export function displayScholarship(value: string | null): string;
export function displayRank(value: number | null): string;
export function resultTitle(result: StudentResult, publication: Publication): string;
