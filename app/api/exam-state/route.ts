import { examExperience } from '../../../lib/server/exam-runtime';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return Response.json((await examExperience(request)).stamp, { headers: { 'Cache-Control': 'private, no-store' } });
}
