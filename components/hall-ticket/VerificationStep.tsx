import type { SearchFields } from '../../lib/hall-ticket.mjs';
import styles from './hall-ticket.module.css';

type Props = {
  criteria: SearchFields;
  verified: boolean;
  pending?: 'verify' | 'search';
  error?: string;
  localOperator?: boolean;
  onVerify: () => void;
  onSearch: () => void;
  onEdit: () => void;
};

export default function VerificationStep({ criteria, verified, pending, error, localOperator, onVerify, onSearch, onEdit }: Props) {
  const name = criteria.name.trim().replace(/\s+/gu, ' ');
  const seat = criteria.seat.trim();
  const disabled = !!pending;

  function submit() {
    if (disabled) return;
    if (verified) onSearch();
    else onVerify();
  }

  const title = localOperator
    ? (verified ? 'Operator session verified' : 'Verify your operator session')
    : (verified ? 'Demo verification complete' : 'Simulated CAPTCHA verification');
  const instruction = localOperator
    ? (verified ? 'You can now search the registrations approved for this session.' : 'Verify your operator session to continue.')
    : (verified ? 'You can now search the fictional registrations.' : 'Complete this demo check to search fictional registrations.');

  return (
    <>
      <div className={styles.criteriaSummary}>
        <span>Searching for</span>
        {name && <strong>{name}</strong>}
        {seat && <strong>Seat {seat}</strong>}
      </div>
      <div className={styles.verification}>
        <strong>{title}</strong>
        <p>{instruction}</p>
      </div>
      {error && <p className={styles.feedback} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={`${styles.primary} ${styles.verificationAction}`} type="button" aria-disabled={disabled || undefined} onClick={submit}>
          {pending === 'verify' ? 'Verifying…' : pending === 'search' ? 'Searching…' : verified ? 'Find student registrations' : localOperator ? 'Verify' : 'Run demo verification'}
          {!pending && <span aria-hidden="true">→</span>}
        </button>
        <button className={styles.secondary} type="button" onClick={onEdit}>Edit details</button>
      </div>
    </>
  );
}
