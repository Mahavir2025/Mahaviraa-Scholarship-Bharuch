import { examExperience } from '../../../lib/server/exam-runtime';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(examExperience().stamp, { headers: { 'Cache-Control': 'private, no-store' } });
}
