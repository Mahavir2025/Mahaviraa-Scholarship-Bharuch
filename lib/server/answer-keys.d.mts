import type { ReleaseGate } from '../exam-lifecycle.mjs';

type UnpublishedStatus = 'unreleased' | 'unavailable';

export type AnswerKeyRow = { title: string } & (
  | { status: UnpublishedStatus }
  | {
    status: 'released';
    kind: 'drive-folder' | 'pdf';
    metadata: string[];
    publishedAt?: string;
    href: string;
    action: 'Open Official Answer Keys' | 'View Answer Key' | 'Download PDF';
  }
);

export type AnswerKeysView = {
  status: UnpublishedStatus | 'partial' | 'released';
  rows: AnswerKeyRow[];
  clarification: { status: UnpublishedStatus | 'closed' } | { status: 'released'; href: string };
};

export function resolveAnswerKeys(raw?: string, gates?: { keysGate?: Exclude<ReleaseGate, 'closed'>; clarificationGate?: ReleaseGate }): AnswerKeysView;
