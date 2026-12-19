import { resultsRuntime } from '../../../../lib/server/results-runtime.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) { return (await resultsRuntime(request)).status; }
