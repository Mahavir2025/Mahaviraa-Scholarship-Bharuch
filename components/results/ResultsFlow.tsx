'use client';

import { useEffect, useRef, useState } from 'react';
import StudentSearchForm, { type SearchMode } from '../hall-ticket/StudentSearchForm';
import HallTicketCaptcha, { type CaptchaAnswer } from '../hall-ticket/HallTicketCaptcha';
import type { ResultResponse, SearchResults } from '../../lib/results/contracts.mjs';
import { ResultsRequestError, resultsClient } from '../../lib/results-client';
import ResultDetails from './ResultDetails';
import styles from './results.module.css';

const errorMessages: Record<string, string> = {
  UNPUBLISHED: 'Results are currently closed. Please check back after the next official update.',
  CAPTCHA_FAILED: 'The verification code was incorrect. Enter the new six-character code and search again.',
  CAPTCHA_EXPIRED: 'The verification code has expired or was already used. Enter the new code and search again.',
  VERIFICATION_REQUIRED: 'Your search session is no longer available. Refine your search and enter a new code.',
  VERIFICATION_EXPIRED: 'Your search session has expired. Refine your search and enter a new code.',
  RESULT_UNAVAILABLE: 'This registration has changed or needs checking. Refine your search or contact the exam office.',
  INVALID_INPUT: 'Check the student name or full seat number and try again.',
  ACCESS_DENIED: 'This selection is no longer available. Refine your search and select the student again.',
  TOO_MANY_REQUESTS: 'Too many requests. Please wait before trying again.',
};

export default function ResultsFlow({ demo }: { demo: boolean }) {
  const [mode, setMode] = useState<SearchMode>('name');
  const [values, setValues] = useState({ name: '', seat: '' });
  const [matches, setMatches] = useState<SearchResults | null>(null);
  const [selected, setSelected] = useState<(ResultResponse & { selectedRef: string }) | null>(null);
  const [captcha, setCaptcha] = useState<CaptchaAnswer | null>(null);
  const [captchaVersion, setCaptchaVersion] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const selectedBefore = useRef(false);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!retry) return;
    const timer = setTimeout(() => setRetry(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [retry]);
  useEffect(() => {
    if (selected) {
      dialog.current?.showModal();
      root.current?.querySelector<HTMLElement>('#selected-result-title')?.focus();
    }
    else if (selectedBefore.current) opener.current?.focus();
    selectedBefore.current = !!selected;
  }, [selected]);

  function showError(cause: unknown) {
    const code = cause instanceof ResultsRequestError ? cause.code : 'UNAVAILABLE';
    setError(errorMessages[code] ?? 'We could not load the results. Check your connection and try again.');
    if (cause instanceof ResultsRequestError) setRetry(cause.retryAfter);
    if (code === 'UNPUBLISHED') { setMatches(null); setSelected(null); }
  }
  function freshCaptcha() {
    setCaptcha(null);
    setCaptchaVersion(value => value + 1);
  }
  function refine() {
    setMatches(null); setError(null); freshCaptcha();
  }
  async function search() {
    if (!captcha || controller.current || retry) return;
    const active = new AbortController(); controller.current = active;
    setPending('search'); setError(null);
    try {
      const result = await resultsClient.search(mode, values[mode], captcha, active.signal);
      if (!active.signal.aborted) {
        setMatches(result);
        requestAnimationFrame(() => list.current?.focus());
      }
    } catch (cause) {
      if (!active.signal.aborted) showError(cause);
    } finally {
      if (!active.signal.aborted) { setPending(null); freshCaptcha(); }
      if (controller.current === active) controller.current = null;
    }
  }
  async function select(ref: string, button: HTMLButtonElement) {
    if (controller.current || retry) return;
    opener.current = button;
    const active = new AbortController(); controller.current = active;
    setPending(ref); setError(null);
    try {
      const response = await resultsClient.result(ref, active.signal);
      if (!active.signal.aborted) setSelected({ ...response, selectedRef: ref });
    } catch (cause) {
      if (!active.signal.aborted) showError(cause);
    } finally {
      if (!active.signal.aborted) setPending(null);
      if (controller.current === active) controller.current = null;
    }
  }

  return (
    <div ref={root} className={styles.flow}>
      <ol className={styles.steps} aria-label="Result progress">
        <li aria-current={!selected ? 'step' : undefined}><span>1</span>Find student</li>
        <li aria-current={selected ? 'step' : undefined}><span>2</span>View result</li>
      </ol>
      <div className={styles.body} hidden={!!selected}>
        <StudentSearchForm mode={mode} value={values[mode]} onChange={value => {
          setValues(previous => ({ ...previous, [mode]: value }));
          if (matches) { setMatches(null); freshCaptcha(); }
          setError(null);
        }} onModeChange={next => { setMode(next); setMatches(null); setError(null); freshCaptcha(); }}
          onContinue={() => void search()} onRefine={refine} pending={!!pending} disabled={!captcha || retry > 0}
          submitLabel="Find Student" results={matches && (
            <div ref={list} className={styles.matches} tabIndex={-1} role="region" aria-label="Matching students">
              <p className={styles.matchCount} role="status">{!matches.matches.length
                ? `No matching student. ${mode === 'seat' ? 'Check the full seat number, including leading zeros.' : 'Try another name or the seat number.'}`
                : matches.truncated ? 'Showing the 10 closest matches. Refine your search to find another student.'
                  : `${matches.matches.length} matching ${matches.matches.length === 1 ? 'student' : 'students'}. Select your registration.`}</p>
              {matches.matches.length > 0 && <ul className={styles.matchList}>
                {matches.matches.map(student => (
                  <li key={student.ref} className={styles.match}>
                    <span className={styles.avatar} aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <circle cx="12" cy="8" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" />
                      </svg>
                    </span>
                    <div className={styles.matchIdentity}>
                      <strong>{student.name}</strong>
                      <small>Admission Std. {student.admissionStandard}{student.medium && <> · {student.medium}</>}</small>
                      <small className={styles.seatLabel}>Seat {student.seat}</small>
                    </div>
                    <button type="button" className={styles.viewButton} disabled={!!pending || retry > 0}
                      aria-label={`View result for ${student.name}, seat ${student.seat}`}
                      onClick={event => void select(student.ref, event.currentTarget)}>
                      {pending === student.ref ? 'Opening…' : 'View Result'}
                      <span aria-hidden="true">↗</span>
                    </button>
                  </li>
                ))}
              </ul>}
            </div>
          )}>
          <HallTicketCaptcha key={captchaVersion} onAnswer={setCaptcha} disabled={!!pending}
            fresh={captchaVersion > 0} endpoint="/api/results/challenge" tokenHeader="x-results-challenge" />
        </StudentSearchForm>
        {error && <p className={styles.error} role="alert">{error}{retry > 0 && ` Try again in ${retry} seconds.`}</p>}
      </div>
      {selected && <dialog ref={dialog} className={styles.dialog} aria-labelledby="selected-result-title"
        onCancel={event => { event.preventDefault(); setSelected(null); }}>
        <ResultDetails {...selected} onBack={() => { setSelected(null); setError(null); }}
          onFindAnother={() => { setSelected(null); refine(); requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement>('[role=tabpanel]:not([hidden]) input')?.focus()); }} />
      </dialog>}
    </div>
  );
}
