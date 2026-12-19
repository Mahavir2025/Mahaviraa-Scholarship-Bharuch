import Image from 'next/image';
import styles from '../app/landing.module.css';
import { examDate, type ExamPhase, type ServiceActions } from '../lib/exam-lifecycle.mjs';
import type { ExamResults } from '../lib/server/exam-experience.mjs';
import type { PreparationKit } from '../lib/server/preparation-kit.mjs';
import CampaignActions, { HallTicketAction } from './CampaignActions';
import PreparationKitLink from './PreparationKitLink';

const transitions = [
  { from: 8, to: 9 },
  { from: 9, to: 10 },
  { from: 10, to: 11 },
];

const headings = {
  EXAM_DAY: ['It’s', 'exam day!'],
  EXAM_COMPLETED: ['The examination', 'has concluded.'],
  EXAM_DATE_PASSED: ['Examination', 'updates.'],
};

function ResultInformation({ results }: { results: ExamResults }) {
  return (
    <section className={styles.resultNote} aria-labelledby="result-title">
      <h2 id="result-title">{results.status === 'published' ? 'Result published'
        : results.status === 'unavailable' ? 'Results temporarily unavailable' : 'Results Coming Soon'}</h2>
      <p>{results.status === 'published' ? 'Select your registration to view your result.'
        : results.status === 'unavailable' ? 'Please try again later. You can still check other examination resources.'
          : 'Result access is currently closed. Please check back for an official update.'}</p>
    </section>
  );
}

export default function ScholarshipHero({ phase, actions, results, preparationKit }: {
  phase: ExamPhase; actions: ServiceActions; results: ExamResults | null; preparationKit: PreparationKit | null;
}) {
  const heading = phase === 'PRE_EXAM' ? null : headings[phase];
  const splitHeading = phase === 'EXAM_COMPLETED';
  const promoteKeys = actions.primary === 'answer-keys';
  const featureKit = actions.primary === 'preparation-kit' ? preparationKit : null;
  const intro = results?.status === 'published' ? 'Find your registration and view the result published by Mahavir Classes.' : phase === 'PRE_EXAM' ? (preparationKit
    ? 'Prepare for the exam with official material from Mahavir Classes.'
    : 'Take the next step towards academic excellence with the Mahaviraa Scholarship Exam.')
    : phase === 'EXAM_DAY' ? 'Wishing all Mahaviraa students the very best for their examination.'
    : promoteKeys ? 'Review your answers using the official resources published by Mahavir Classes.'
    : phase === 'EXAM_COMPLETED' ? 'Thank you for taking part. Official answer keys will appear here once they’re published.'
    : 'Check here for official updates from Mahavir Classes on the December examination.';

  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={`${styles.frame} ${styles.heroInner}`}>
        <div className={styles.heroCopy}>
          <h1 id="hero-title" className={heading ? `${styles.heroTitle} ${styles.lifecycleTitle}` : styles.heroTitle}>
            <span className={styles.examName}>Mahaviraa Scholarship Exam 2027–28</span>
            {heading ? (
              splitHeading ? <><span>{heading[0]}</span><span className={styles.headlineAccent}>{heading[1]}</span></>
                : <span>{heading[0]} <em className={styles.headlineAccent}>{heading[1]}</em></span>
            ) : (
              <><span>Your ambition.</span><span>Your opportunity.</span><span>Your <em className={styles.headlineAccent}>next chapter.</em></span></>
            )}
          </h1>
          {(!featureKit || heading) && <p className={styles.intro}>{intro}</p>}

          <div className={styles.examFacts}>
            <div>
              <strong className={styles.scholarshipValue}><span>Up to</span> 100%</strong>
              <span className={styles.factLabel}>Scholarship</span>
            </div>
            <div>
              <strong><time dateTime={examDate.iso}>{examDate.label}</time></strong>
              <span className={styles.factLabel}>Exam date · {examDate.weekday}</span>
            </div>
          </div>

          {featureKit ? (
            <div className={styles.heroCampaign}>
              <section className={styles.preparationCard} aria-labelledby="hero-preparation-title">
                <h2 id="hero-preparation-title">Prepare with confidence</h2>
                <p>Official study material from Mahavir Classes.</p>
                <PreparationKitLink kit={featureKit} label={`Get ${featureKit.title}`} className={styles.heroKitButton} />
              </section>
              <HallTicketAction available={actions.showHallTicket} />
            </div>
          ) : <CampaignActions actions={actions} preparationKit={preparationKit} className={styles.actions} />}
          {results && <ResultInformation results={results} />}
        </div>

        <Image
          className={styles.artwork}
          src="/mahaviraa-scholarship-hero-2027-28.png"
          alt=""
          width={2400}
          height={1500}
          sizes="(max-width: 520px) calc(100vw - 40px), (max-width: 580px) 480px, (max-width: 636px) 91vw, (max-width: 900px) 580px, (max-width: 1472px) 51vw, 752px"
          preload
        />
      </div>

      <div className={styles.eligibility}>
        <div className={`${styles.frame} ${styles.eligibilityInner}`}>
          <h2>Eligibility</h2>
          <ul role="list" className={styles.transitions}>
            {transitions.map(({ from, to }) => (
              <li key={from} aria-label={`Standard ${from} to Standard ${to}`}>
                Std. {from} <span aria-hidden="true">→</span> {to}
              </li>
            ))}
          </ul>
          <p className={styles.eligibilityDetails}>
            <span>Science &amp; Commerce for Std. 11</span>
            <span>CBSE &amp; GSEB</span>
          </p>
        </div>
      </div>
    </section>
  );
}
