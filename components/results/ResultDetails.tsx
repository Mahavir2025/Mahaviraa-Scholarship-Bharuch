import type { ResultResponse } from '../../lib/results/contracts.mjs';
import { displayRank, displayScholarship, resultTitle } from '../../lib/results/display.mjs';
import styles from './results.module.css';
import ResultPng from './ResultPng';

const messages = {
  absent: 'This student was marked absent for the examination. Contact the exam office if this needs to be checked.',
  pending: 'This result has not been declared yet. Please check again after the next official update.',
  'office-review': 'This result needs verification by the exam office. Please contact the office for help.',
};

export default function ResultDetails({ result, sample, artwork, selectedRef, onBack, onFindAnother }: ResultResponse & {
  selectedRef: string; onBack: () => void; onFindAnother: () => void;
}) {
  const details = (
    <div className={styles.detailsBody}>
      <h3 className={styles.studentName}>{result.name}</h3>
      <dl className={styles.identity} aria-label="Student information">
        <div><dt>Seat Number</dt><dd>{result.seat}</dd></div>
        <div><dt>Standard</dt><dd>{result.admissionStandard}</dd></div>
      </dl>
      {result.status === 'declared' ? (
        <dl className={styles.scores} aria-label="Result summary">
          <div className={styles.marks}>
            <dt><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h9l5 5v13H5zM14 3v5h5M9 17v-3m3 3v-6m3 6v-4" /></svg> Marks Obtained</dt>
            <dd>{result.marks}<small>out of {result.maximum}</small></dd>
          </div>
          <div className={styles.scholarship}>
            <dt><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6" /><path d="m8 14-2 7 6-3 6 3-2-7" /></svg> Scholarship Percentage</dt>
            <dd className={result.scholarship === null ? styles.pendingValue : undefined}>{displayScholarship(result.scholarship)}</dd>
          </div>
          <div className={styles.rank}>
            <dt><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 12-5-9h6l3 5 3-5h6l-5 9" /><circle cx="12" cy="16" r="5" /><path d="m10 16 2-2 2 2" /></svg> Rank</dt>
            <dd className={result.rank === null ? styles.pendingValue : undefined}>{displayRank(result.rank)}</dd>
          </div>
        </dl>
      ) : <p className={styles.resultNotice}>{messages[result.status]}</p>}
    </div>
  );
  return (
    <article className={styles.details} aria-labelledby="selected-result-title" data-result-status={result.status}>
      <header className={styles.detailsHeader}>
        <div className={styles.dialogHeading}>
          <span className={styles.headingIcon} aria-hidden="true">
            <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m2 9 10-5 10 5-10 5-10-5Z" /><path d="M6 11v6c3.5 2.5 8.5 2.5 12 0v-6M22 9v7" />
            </svg>
          </span>
          <div>
            <h2 id="selected-result-title" tabIndex={-1}>{resultTitle(result, result.publication)}</h2>
            {sample && <span className={styles.sampleLabel}>SAMPLE · Fictional result</span>}
          </div>
        </div>
        <button type="button" className={styles.closeButton} aria-label="Close result and return to search" onClick={onBack}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      {result.status === 'declared' ? <ResultPng result={result} artwork={artwork} selectedRef={selectedRef} details={details} onFindAnother={onFindAnother} />
        : <><div className={styles.scrollBody}>{details}</div><footer className={styles.dialogFooter}><button className={styles.secondaryAction} onClick={onFindAnother}>Find Another Student</button></footer></>}
    </article>
  );
}
