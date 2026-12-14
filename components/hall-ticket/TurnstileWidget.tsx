import { useEffect, useRef, useState } from 'react';
import { turnstileAction } from '../../lib/hall-ticket.mjs';
import styles from './hall-ticket.module.css';

type Turnstile = {
  render: (target: HTMLElement, options: {
    sitekey: string;
    action: string;
    size: 'compact';
    theme: 'light';
    retry: 'never';
    'response-field': false;
    'refresh-expired': 'manual';
    'refresh-timeout': 'manual';
    callback: (token: string) => void;
    'error-callback': () => boolean;
    'expired-callback': () => void;
    'timeout-callback': () => void;
    'unsupported-callback': () => void;
  }) => string;
  remove: (id: string) => void;
};

function turnstile() {
  return (window as Window & { turnstile?: Turnstile }).turnstile;
}

let scriptLoad: Promise<Turnstile> | undefined;

function loadTurnstile() {
  const ready = turnstile();
  if (ready) return Promise.resolve(ready);
  scriptLoad ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = window.setTimeout(failure, 8000);
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;

    function failure() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('Turnstile unavailable'));
    }

    script.onload = () => {
      const widget = turnstile();
      if (!widget) {
        failure();
        return;
      }
      window.clearTimeout(timeout);
      resolve(widget);
    };
    script.onerror = failure;
    document.head.append(script);
  }).catch(error => {
    scriptLoad = undefined;
    throw error;
  });
  return scriptLoad;
}

type Props = { siteKey: string; onToken: (token: string | null) => void };

function Challenge({ siteKey, onToken, onRetry }: Props & { onRetry: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'passed' | 'expired' | 'unavailable'>('loading');

  useEffect(() => {
    let active = true;
    let widget: Turnstile | undefined;
    let id: string | undefined;

    function unavailable() {
      if (!active) return;
      onToken(null);
      setState('unavailable');
    }

    function expired() {
      if (!active) return;
      onToken(null);
      setState('expired');
    }

    void loadTurnstile().then(api => {
      if (!active || !container.current) return;
      widget = api;
      setState('ready');
      id = api.render(container.current, {
        sitekey: siteKey, action: turnstileAction, size: 'compact', theme: 'light', retry: 'never',
        'response-field': false, 'refresh-expired': 'manual', 'refresh-timeout': 'manual',
        callback: token => {
          if (!active) return;
          onToken(token);
          setState('passed');
        },
        'error-callback': () => { unavailable(); return true; },
        'expired-callback': expired,
        'timeout-callback': expired,
        'unsupported-callback': unavailable,
      });
    }).catch(unavailable);

    return () => {
      active = false;
      if (id !== undefined) widget?.remove(id);
    };
  }, [siteKey, onToken]);

  const failed = state === 'expired' || state === 'unavailable';
  return (
    <div className={styles.challenge}>
      <div ref={container} hidden={failed} />
      {state === 'loading' && <p role="status">Loading the verification check…</p>}
      {state === 'passed' && <p role="status">Check completed. Choose Verify to continue.</p>}
      {failed && <>
        <p role="alert">{state === 'expired' ? 'The check expired. Start a new check to continue.' : 'The verification check could not load. Try again.'}</p>
        <button type="button" className={styles.secondary} onClick={onRetry}>Reload verification check</button>
      </>}
    </div>
  );
}

export default function TurnstileWidget({ siteKey, onToken }: Props) {
  const [attempt, setAttempt] = useState(0);
  return <Challenge key={attempt} siteKey={siteKey} onToken={onToken} onRetry={() => {
    onToken(null);
    setAttempt(value => value + 1);
  }} />;
}
