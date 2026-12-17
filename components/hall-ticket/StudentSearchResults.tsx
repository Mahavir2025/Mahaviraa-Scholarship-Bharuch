import type { SearchResult } from '../../lib/hall-ticket.mjs';
import styles from './hall-ticket.module.css';

type Props = {
  result: SearchResult;
  loadingRef?: string;
  error?: string;
  onSelect: (ref: string) => void;
  onEdit: () => void;
};

export default function StudentSearchResults({ result, loadingRef, error, onSelect, onEdit }: Props) {
  const { matches, truncated } = result;
  return (
    <>
      {truncated ? (
        <p className={styles.feedbackNeutral}>Enter more of the registered name or add your seat number to narrow the search.</p>
      ) : matches.length === 0 ? (
        <p className={styles.feedbackNeutral}>Check the name and seat number, including any leading zeros. If your details are correct, contact the exam office.</p>
      ) : (
        <>
          <p className={styles.stageIntro}>Choose the registration that matches your details.</p>
          <ul className={styles.matchList} role="list" aria-label="Matching registrations">
            {matches.map(match => (
              <li key={match.ref}>
                <button className={styles.match} type="button" aria-disabled={loadingRef ? true : undefined} onClick={() => onSelect(match.ref)}>
                  <span><strong>{match.name}</strong><small>Seat {match.seat} · Admission Std. {match.admissionStandard} · {match.medium}</small></span>
                  <span className={styles.selectLabel}>{loadingRef === match.ref ? 'Opening…' : 'Select'} <span aria-hidden="true">→</span></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className={styles.feedback} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.secondary} type="button" onClick={onEdit}>Edit search</button>
      </div>
    </>
  );
}
