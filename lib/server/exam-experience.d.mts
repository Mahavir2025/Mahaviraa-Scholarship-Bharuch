import type { ExamPhase, ResultView } from '../exam-lifecycle.mjs';
import type { AnswerKeysView } from './answer-keys.mjs';
import type { PreparationKit } from './preparation-kit.mjs';

export type ExamStamp = { revision: string; checkAfterMs: number };
export type ExamResults = ResultView;

export function resolveExamExperience(input: { schedule?: string; answers?: string; preparationKit?: string;
  results?: { status: 'closed' | 'unavailable'; remoteClosed?: boolean } | { status: 'published'; publication: 'provisional' | 'final' }; now: number }): {
  phase: ExamPhase;
  answerKeys: AnswerKeysView;
  results: ExamResults | null;
  preparationKit: PreparationKit | null;
  stamp: ExamStamp;
};
