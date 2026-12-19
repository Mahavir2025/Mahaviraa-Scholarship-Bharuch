import 'server-only';
import { resolveExamExperience } from './exam-experience.mjs';
import { resultsRuntime } from './results-runtime.mjs';

export async function examExperience(request: Request, runtime?: Awaited<ReturnType<typeof resultsRuntime>>) {
  const results = runtime ?? await resultsRuntime(request);
  return resolveExamExperience({
    schedule: process.env.MAHAVIRAA_EXAM_LIFECYCLE_CONFIG,
    answers: process.env.MAHAVIRAA_ANSWER_KEYS_CONFIG,
    preparationKit: process.env.MAHAVIRAA_PREPARATION_KIT_CONFIG,
    results: results.availability,
    now: Date.now(),
  });
}
