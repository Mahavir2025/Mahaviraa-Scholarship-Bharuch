import { useState } from 'react';
import type { Criteria } from '../../lib/hall-ticket.mjs';
import TurnstileWidget from './TurnstileWidget';
import styles from './hall-ticket.module.css';

type Props = {
  criteria: Criteria;
  verified: boolean;
  pending?: 'verify' | 'search';
  error?: string;
  siteKey?: string;
  challengeAttempt: number;
  onVerify: (token?: string) => void;
  onSearch: () => void;
  onEdit: () => void;
};

export default function VerificationStep({ criteria, verified, pending, error, siteKey, challengeAttempt, onVerify, onSearch, onEdit }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const { admissionStandard, medium, stream } = criteria.filters;
  const summary = [admissionStandard && `Admission Std. ${admissionStandard}`, medium, stream].filter(Boolean).join(' · ');
  const disabled = !!pending || (!!siteKey && !verified && !token);

  function submit() {
    if (disabled) return;
    if (verified) onSearch();
    else {
      onVerify(token ?? undefined);
      setToken(null);
    }
  }

  return (
    <>
      <div className={styles.criteriaSummary}>
        <span>Searching for</span>
        <strong>{criteria.name.trim().replace(/\s+/gu, ' ')}</strong>
        {summary && <span>{summary}</span>}
      </div>
      <div className={styles.verification}>
        <strong>{verified ? (siteKey ? 'Verification complete' : 'Demo verification complete') : (siteKey ? 'Verification check' : 'Simulated CAPTCHA verification')}</strong>
        <p>{verified ? (siteKey ? 'You can now search for your registration.' : 'You can now search the fictional registrations.')
          : (siteKey ? 'Complete the check below before searching.' : 'Complete this demo check to search fictional registrations.')}</p>
        {siteKey && !verified && <TurnstileWidget key={challengeAttempt} siteKey={siteKey} onToken={setToken} />}
      </div>
      {error && <p className={styles.feedback} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={`${styles.primary} ${styles.verificationAction}`} type="button" aria-disabled={disabled || undefined} onClick={submit}>
          {pending === 'verify' ? 'Verifying…' : pending === 'search' ? 'Searching…' : verified ? 'Find student registrations' : siteKey ? 'Verify' : 'Run demo verification'}
          {!pending && <span aria-hidden="true">→</span>}
        </button>
        <button className={styles.secondary} type="button" onClick={onEdit}>Edit details</button>
      </div>
    </>
  );
}
