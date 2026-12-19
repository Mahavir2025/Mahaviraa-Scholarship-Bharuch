import { headers } from 'next/headers';
import ResultsWorkspace from '../../components/results/ResultsWorkspace';
import { resultsRuntime } from '../../lib/server/results-runtime.mjs';
import { examExperience } from '../../lib/server/exam-runtime';
import ExamStateRefresh from '../../components/ExamStateRefresh';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Results | Mahaviraa Scholarship', robots: { index: false, follow: false } };

export default async function ResultsPage() {
  const incoming = await headers();
  const host = incoming.get('host') ?? 'invalid.local';
  const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https';
  const request = new Request(`${protocol}://${host}/results`, { headers: incoming });
  const runtime = await resultsRuntime(request);
  const status: { open: boolean; publication: 'provisional' | 'final' } = await runtime.status.json();
  return <><ResultsWorkspace open={status.open} demo={runtime.demo} publication={status.publication} unavailable={runtime.availability.status === 'unavailable'} /><ExamStateRefresh {...(await examExperience(request, runtime)).stamp} /></>;
}
