import type { Artwork, PublishedResult } from './contracts.mjs';
export function paintResult(context: CanvasRenderingContext2D, result: PublishedResult, artwork: Artwork): void;
export function createResultPng(result: PublishedResult, artwork: Artwork, template: Blob): Promise<Blob>;
export function resultFilename(result: PublishedResult, sample: boolean, localPreview?: boolean): string;
