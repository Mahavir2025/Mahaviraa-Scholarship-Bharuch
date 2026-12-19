import { resultsRuntime } from '../../../lib/server/results-runtime.mjs';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  return (await resultsRuntime(request)).portal.handle(request);
}
