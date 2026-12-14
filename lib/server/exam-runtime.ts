import 'server-only';
import { resolveExamExperience } from './exam-experience.mjs';

export function examExperience() {
  return resolveExamExperience({
    schedule: process.env.MAHAVIRAA_EXAM_LIFECYCLE_CONFIG,
    answers: process.env.MAHAVIRAA_ANSWER_KEYS_CONFIG,
    preparationKit: process.env.MAHAVIRAA_PREPARATION_KIT_CONFIG,
    now: Date.now(),
  });
}
