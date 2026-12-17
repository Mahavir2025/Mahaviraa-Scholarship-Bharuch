import type { SearchResult } from '../../lib/hall-ticket.mjs';
import DownloadIcon from '../DownloadIcon';
import styles from './hall-ticket.module.css';

type Props = {
  result: SearchResult;
  byName: boolean;
  loadingRef?: string;
  error?: string;
  onSelect: (ref: string) => void;
};

export default function StudentSearchResults({ result, byName, loadingRef, error, onSelect }: Props) {
  const { matches, truncated } = result;
  return (
    <div className={styles.resultPanel} role="region" aria-label="Search results" tabIndex={-1}>
      {matches.length === 0 && truncated ? (
        <p className={styles.resultMessage}>Try a longer name or search by seat number to find your registration.</p>
      ) : matches.length === 0 ? (
        <p className={styles.resultMessage}><strong>No matching student.</strong>{' '}
          {byName ? 'Check the spelling or try the seat number.' : 'Check the full seat number, including any leading zeros.'}</p>
      ) : (
        <>
          <p className={styles.resultMessage}>{truncated
            ? `Showing the ${matches.length} closest matches. Add another name or use the optional filters to narrow your search.`
            : matches.length === 1 ? '1 matching registration' : `${matches.length} matching registrations`}</p>
          <ul className={styles.matchList} role="list" aria-label="Matching registrations">
            {matches.map(match => (
              <li key={match.ref} className={styles.match}>
                <span className={styles.studentIcon} aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
                    <circle cx="12" cy="8" r="3.25" /><path d="M5 20v-1a7 7 0 0 1 14 0v1" />
                  </svg>
                </span>
                <div className={styles.matchIdentity}>
                  <strong>{match.name}</strong>
                  <small>Admission Std. {match.admissionStandard} <span aria-hidden="true">·</span> {match.medium}</small>
                </div>
                <button className={`${styles.primary} ${styles.matchAction}`} type="button"
                  aria-label={`Download hall ticket for ${match.name}`} aria-disabled={!!loadingRef || undefined}
                  onClick={() => { if (!loadingRef) onSelect(match.ref); }}>
                  <DownloadIcon /> {loadingRef === match.ref ? 'Opening…' : 'Download'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className={styles.feedback} role="alert">{error}</p>}
    </div>
  );
}
