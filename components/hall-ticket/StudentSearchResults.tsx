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
        <p className={styles.feedbackNeutral}>This search matched too many registrations. Enter more of the name or choose an academic filter.</p>
      ) : matches.length === 0 ? (
        <p className={styles.feedbackNeutral}>Check the spelling of the registered name or clear a filter and try again.</p>
      ) : (
        <>
          {matches.some(match => match.kind === 'selectable') && <p className={styles.stageIntro}>Choose the registration that matches your details.</p>}
          <ul className={styles.matchList} role="list" aria-label="Matching registrations">
            {matches.map(match => {
              const details = [`Admission Std. ${match.admissionStandard}`, match.medium, match.stream].filter(Boolean).join(' · ');
              if (match.kind === 'ambiguous') {
                return (
                  <li className={styles.ambiguous} key={JSON.stringify([match.name, details])}>
                    <strong>{match.name}</strong>
                    <span>{details}</span>
                    <p>{match.count} registrations share these details. Contact the exam office to confirm your record.</p>
                  </li>
                );
              }
              return (
                <li key={match.ref}>
                  <button className={styles.match} type="button" aria-disabled={loadingRef ? true : undefined} onClick={() => onSelect(match.ref)}>
                    <span><strong>{match.name}</strong><small>{details}</small></span>
                    <span className={styles.selectLabel}>{loadingRef === match.ref ? 'Opening…' : 'Select'} <span aria-hidden="true">→</span></span>
                  </button>
                </li>
              );
            })}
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
