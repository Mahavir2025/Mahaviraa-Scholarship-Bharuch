import Image from 'next/image';
import { useEffect, useId, useState } from 'react';
import styles from './hall-ticket.module.css';

type Challenge = { image: string; token: string };
export type CaptchaAnswer = { token: string; answer: string };

export default function HallTicketCaptcha({ onAnswer, disabled, fresh, endpoint = '/api/hall-ticket/challenge',
  tokenHeader = 'x-hall-ticket-challenge' }: {
  onAnswer: (value: CaptchaAnswer | null) => void;
  disabled?: boolean;
  fresh?: boolean;
  endpoint?: string;
  tokenHeader?: string;
}) {
  const id = useId();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; challenge: Challenge | null } | null>(null);
  const [text, setText] = useState('');
  const ready = result?.attempt === attempt;
  const challenge = ready ? result.challenge : null;

  useEffect(() => {
    const controller = new AbortController();
    let image: string | undefined;

    async function load() {
      const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
      const token = response.headers.get(tokenHeader);
      if (!response.ok || !token || response.headers.get('content-type') !== 'image/png') throw new Error('CAPTCHA unavailable');
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      image = URL.createObjectURL(blob);
      setResult({ attempt, challenge: { image, token } });
    }

    void load().catch(() => {
      if (!controller.signal.aborted) setResult({ attempt, challenge: null });
    });
    return () => {
      controller.abort();
      if (image) URL.revokeObjectURL(image);
    };
  }, [attempt, endpoint, tokenHeader]);

  function refresh() {
    setText('');
    onAnswer(null);
    setAttempt(value => value + 1);
  }

  return (
    <div className={`${styles.field} ${styles.captcha}`}>
      <label htmlFor={`${id}-answer`}>{fresh ? 'Enter a new code for this search' : 'Enter the six characters'}</label>
      <div className={styles.captchaControls}>
        <div className={styles.captchaImage}>
          {challenge && <Image unoptimized src={challenge.image} alt="Verification code image" width={224} height={64} />}
        </div>
        <button className={styles.secondary} type="button" onClick={refresh} disabled={disabled}>Refresh code</button>
      </div>
      <input id={`${id}-answer`} value={text} disabled={!challenge || disabled} type="text"
        aria-describedby={`${id}-hint`} autoComplete="off" autoCapitalize="characters" maxLength={6} spellCheck={false}
        onChange={event => {
          const answer = event.currentTarget.value;
          setText(answer);
          onAnswer(challenge && /^[a-z0-9]{6}$/i.test(answer) ? { token: challenge.token, answer } : null);
        }} />
      <p id={`${id}-hint`} className={styles.fieldHint} role="status">
        {ready && !challenge ? 'The code could not be loaded. Refresh it to retry.'
          : !ready ? 'Loading verification code.' : 'Letters are case-insensitive. Call the exam office for help if you cannot read the code.'}
      </p>
    </div>
  );
}
