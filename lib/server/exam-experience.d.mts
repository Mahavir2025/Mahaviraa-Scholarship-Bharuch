import type { ExamPhase } from '../exam-lifecycle.mjs';
import type { AnswerKeysView } from './answer-keys.mjs';
import type { PreparationKit } from './preparation-kit.mjs';

export type ExamStamp = { revision: string; checkAfterMs: number };
export type ExamResults = { status: 'unannounced' } | { status: 'announced'; date: string; dateLabel: string } | { status: 'published'; href: string };

export function resolveExamExperience(input: { schedule?: string; answers?: string; preparationKit?: string; now: number }): {
  phase: ExamPhase;
  answerKeys: AnswerKeysView;
  results: ExamResults | null;
  preparationKit: PreparationKit | null;
  stamp: ExamStamp;
};
