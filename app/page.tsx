import { headers } from 'next/headers';
import AnswerKeysSection from '../components/answer-keys/AnswerKeysSection';
import ExamStateRefresh from '../components/ExamStateRefresh';
import HallTicketWorkspace from '../components/hall-ticket/HallTicketWorkspace';
import ScholarshipHero from '../components/ScholarshipHero';
import SiteFooter from '../components/SiteFooter';
import SiteHeader from '../components/SiteHeader';
import ticketStyles from '../components/hall-ticket/hall-ticket.module.css';
import { demoEnabled } from '../lib/demo.mjs';
import { serviceActions } from '../lib/exam-lifecycle.mjs';
import { examExperience } from '../lib/server/exam-runtime';
import { liveHallTicketPortal } from '../lib/server/hall-ticket-runtime';
import ResultsWorkspace from '../components/results/ResultsWorkspace';
import { resultsRuntime } from '../lib/server/results-runtime.mjs';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const incoming = await headers();
  const host = incoming.get('host') ?? 'invalid.local';
  const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https';
  const request = new Request(`${protocol}://${host}/`, { headers: incoming });
  const results = await resultsRuntime(request);
  const exam = await examExperience(request, results);
  const demo = demoEnabled();
  const publicSearch = liveHallTicketPortal()?.servesHost(host) ?? false;
  const actions = serviceActions(exam.phase, exam.answerKeys.status, demo || publicSearch, !!exam.preparationKit, exam.results);
  const afterExamDate = exam.phase === 'EXAM_COMPLETED' || exam.phase === 'EXAM_DATE_PASSED';

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <SiteHeader {...actions} preparationKit={exam.preparationKit} />
      <main id="main" tabIndex={-1}>
        <ScholarshipHero phase={exam.phase} actions={actions} results={exam.results} preparationKit={exam.preparationKit} />
        {exam.results && <ResultsWorkspace embedded open={results.availability.status === 'published'}
          publication={results.availability.status === 'published' ? results.availability.publication : undefined}
          demo={results.demo} unavailable={results.availability.status === 'unavailable'} />}
        <section className="services" aria-labelledby="services-title">
          <div className="container">
            <div className="section-intro">
              <div>
                <p className="eyebrow">STUDENT SERVICES</p>
                <h2 id="services-title">{afterExamDate ? 'Official examination resources' : 'Everything you need for exam day.'}</h2>
              </div>
              <p>{afterExamDate ? 'Check answer-key availability and official updates.' : 'Check hall ticket availability and find official examination resources.'}</p>
            </div>
            <div className={ticketStyles.serviceGrid}>
              <HallTicketWorkspace demo={demo} publicSearch={publicSearch} />
              <AnswerKeysSection view={exam.answerKeys} phase={exam.phase} />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter actions={actions} preparationKit={exam.preparationKit} />
      <ExamStateRefresh {...exam.stamp} />
    </>
  );
}
