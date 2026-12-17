'use client';

import { useEffect, useRef, useState } from 'react';
import { hallTicketClient, HallTicketRequestError } from '../lib/hall-ticket-client';
import type { SearchFields, SearchResult, Ticket } from '../lib/hall-ticket.mjs';
import HallTicketCaptcha, { type CaptchaAnswer } from './hall-ticket/HallTicketCaptcha';
import StudentSearchForm from './hall-ticket/StudentSearchForm';
import VerificationStep from './hall-ticket/VerificationStep';
import StudentSearchResults from './hall-ticket/StudentSearchResults';
import HallTicketPreview from './hall-ticket/HallTicketPreview';
import styles from './hall-ticket/hall-ticket.module.css';

type Verification = { stage: 'verify'; verified?: boolean; proof?: string; pending?: 'verify' | 'search'; error?: string };
type Results = { stage: 'results'; proof?: string; result: SearchResult; loadingRef?: string; error?: string };
type Preview = { stage: 'preview'; ticket: Ticket; previous: Results; pending?: 'download' | 'reset'; error?: string };
type View = { stage: 'search'; pending?: boolean; error?: string } | Verification | Results | Preview;

const steps = [
  { stage: 'search', label: 'Search' },
  { stage: 'verify', label: 'Verify' },
  { stage: 'results', label: 'Select' },
  { stage: 'preview', label: 'Download' },
];

const initialCriteria = { name: '', seat: '' };

function heading(view: View) {
  switch (view.stage) {
    case 'search': return 'Registration details';
    case 'verify': return 'Verify before searching';
    case 'results':
      if (view.result.truncated) return 'Narrow your search';
      if (!view.result.matches.length) return 'No matching registrations';
      return 'Select your registration';
    case 'preview': return 'Hall ticket preview';
  }
}

function verificationRecovery(error: unknown, demo: boolean): Verification | null {
  if (!(error instanceof HallTicketRequestError)) return null;
  const prefix = demo ? 'Demo verification' : 'Verification';
  if (error.code === 'VERIFICATION_EXPIRED') {
    return { stage: 'verify', error: `${prefix} expired. Run it again to continue with these search details.` };
  }
  if (error.code === 'VERIFICATION_REQUIRED') {
    return { stage: 'verify', error: `${prefix} is required. Run it again to continue with these search details.` };
  }
  return null;
}

function messageFor(error: unknown, fallback: string) {
  if (!(error instanceof HallTicketRequestError)) return fallback;
  switch (error.code) {
    case 'CAPTCHA_EXPIRED': return 'The check expired or was already used. Complete the new check to continue.';
    case 'CAPTCHA_FAILED': return 'The check could not be verified. Complete the new check to retry.';
    case 'TOO_MANY_REQUESTS': return 'There have been too many requests. Wait a moment and try again.';
    case 'ACCESS_DENIED': return 'Access to these details is unavailable. Contact the exam office for help.';
    case 'INVALID_INPUT': return 'Check your name and seat number, then edit your search.';
    case 'SEARCH_CHANGED': return 'This selection is out of date. Edit the search and try again.';
    case 'NOT_RELEASED': return 'This hall ticket PDF has not been released.';
    case 'PDF_UNAVAILABLE': return 'The official PDF is unavailable. Contact the exam office for help.';
    default: return fallback;
  }
}

export default function HallTicket({ demo, publicSearch, localOperator }: { demo: boolean; publicSearch?: boolean; localOperator?: boolean }) {
  const [criteria, setCriteria] = useState<SearchFields>(initialCriteria);
  const [view, setView] = useState<View>({ stage: 'search' });
  const [captcha, setCaptcha] = useState<CaptchaAnswer | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const previousStage = useRef<View['stage']>('search');

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (view.stage === previousStage.current) return;
    previousStage.current = view.stage;
    stageHeading.current?.focus({ preventScroll: true });
    stageHeading.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [view.stage]);

  function goTo(next: View) {
    request.current?.abort();
    request.current = null;
    if (next.stage === 'search') setCaptcha(null);
    setView(next);
  }

  async function perform<T>(pending: View, run: (signal: AbortSignal) => Promise<T>, complete: (result: T) => View, fail: (error: unknown) => View) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setView(pending);
    const timeout = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      request.current = null;
      setView(fail(new HallTicketRequestError('UNAVAILABLE')));
    }, 12000);

    try {
      const result = await run(controller.signal);
      if (!controller.signal.aborted) setView(complete(result));
    } catch (error) {
      if (!controller.signal.aborted) setView(fail(error));
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
  }

  function verify() {
    void perform({ stage: 'verify', pending: 'verify' }, hallTicketClient.verify,
      ({ proof, verified }) => {
        if (demo ? !proof : verified !== true) throw new HallTicketRequestError('UNAVAILABLE');
        return { stage: 'verify', proof, verified: true };
      },
      error => {
        return { stage: 'verify', error: messageFor(error, demo
          ? 'The demo check could not be completed. Run verification again to retry.'
          : 'The verification service is temporarily unavailable. Complete the new check to retry.') };
      });
  }

  function search(proof?: string) {
    void perform({ stage: 'verify', verified: true, proof, pending: 'search' }, signal => hallTicketClient.search(criteria, proof, signal),
      result => ({ stage: 'results', proof, result }),
      error => verificationRecovery(error, demo) ?? {
        stage: 'verify', verified: true, proof, error: messageFor(error, 'Search is temporarily unavailable. Try again in a moment.'),
      });
  }

  function searchPublic() {
    if (!captcha) return;
    void perform<View>({ stage: 'search', pending: true }, async signal => {
      const result = await hallTicketClient.search(criteria, undefined, signal, captcha);
      const results: Results = { stage: 'results', result };
      if (result.matches.length !== 1) return results;
      try {
        const { ticket } = await hallTicketClient.ticket(result.matches[0].ref, undefined, signal);
        return { stage: 'preview', ticket, previous: results };
      } catch (error) {
        return { ...results, error: messageFor(error, 'The ticket could not be opened. Select the registration to retry.') };
      }
    }, result => {
      setCaptcha(null);
      return result;
    }, error => {
      setCaptcha(null);
      setCaptchaAttempt(value => value + 1);
      return { stage: 'search', error: messageFor(error, 'Search is temporarily unavailable. Refresh the code and try again.') };
    });
  }

  function recoverVerification(error: unknown): View | null {
    const recovery = verificationRecovery(error, demo);
    return publicSearch && recovery ? { stage: 'search', error: 'Your search expired. Enter a new code to continue.' } : recovery;
  }

  function select(results: Results, ref: string) {
    const { proof, result } = results;
    void perform({ stage: 'results', proof, result, loadingRef: ref }, signal => hallTicketClient.ticket(ref, proof, signal),
      ({ ticket }) => ({ stage: 'preview', ticket, previous: { stage: 'results', proof, result } }),
      error => recoverVerification(error) ?? {
        stage: 'results', proof, result,
        error: error instanceof HallTicketRequestError && error.code === 'TICKET_UNAVAILABLE'
          ? 'This ticket is unavailable. Search again or contact the exam office if the details are correct.'
          : messageFor(error, 'The ticket could not be opened right now. Select the registration again to retry.'),
      });
  }

  function download(preview: Preview) {
    const document = preview.ticket.download;
    if (demo || document.status !== 'available') return;
    void perform({ ...preview, pending: 'download', error: undefined }, signal => hallTicketClient.download(document.href, signal),
      destination => {
        const link = window.document.createElement('a');
        link.href = destination;
        link.rel = 'noreferrer';
        link.click();
        return preview;
      }, error => recoverVerification(error) ?? {
        ...preview, error: messageFor(error, 'The download service is temporarily unavailable. Try again in a moment.'),
      });
  }

  function reset() {
    if (!demo && view.stage === 'preview') {
      void perform({ ...view, pending: 'reset', error: undefined }, hallTicketClient.reset, () => {
        setCriteria(initialCriteria);
        return { stage: 'search' };
      }, error => ({ ...view, error: messageFor(error, 'Could not reset your session. Try again in a moment.') }));
      return;
    }
    setCriteria(initialCriteria);
    goTo({ stage: 'search' });
  }

  const displayedSteps = publicSearch ? steps.filter(step => step.stage !== 'verify') : steps;
  const stepIndex = displayedSteps.findIndex(step => step.stage === view.stage);
  const announcement = view.stage === 'search' && view.pending ? 'Searching registrations.' : view.stage === 'verify' ? (
    view.pending === 'search' ? 'Searching registrations.'
      : view.pending === 'verify' ? (demo ? 'Running demo verification.' : 'Verifying the check.')
        : view.verified ? (demo ? 'Demo verification complete.' : 'Verification complete.') : ''
  ) : view.stage === 'results' ? (
    view.loadingRef ? 'Opening hall ticket.' : view.result.matches.length === 1 ? 'One matching entry.'
      : view.result.matches.length > 1 ? `${view.result.matches.length} matching entries.` : ''
  ) : '';

  return (
    <>
      <ol className={publicSearch ? `${styles.progress} ${styles.publicProgress}` : styles.progress} aria-label="Hall ticket progress" role="list">
        {displayedSteps.map((step, index) => (
          <li key={step.stage} aria-current={index === stepIndex ? 'step' : undefined} data-complete={index < stepIndex || undefined}>
            <span className={styles.stepNumber} aria-hidden="true">{index < stepIndex ? '✓' : index + 1}</span>
            {step.label}{index < stepIndex && <span className={styles.srOnly}>, complete</span>}
          </li>
        ))}
      </ol>
      <div className={styles.stage}>
        <h4 className={styles.stageHeading} ref={stageHeading} tabIndex={-1}>{heading(view)}</h4>
        <p className={styles.srOnly} role="status">{announcement}</p>
        {view.stage === 'search' && (
          <>
            {view.error && <p className={styles.feedback} role="alert">{view.error}</p>}
            <StudentSearchForm criteria={criteria} onChange={setCriteria} onContinue={publicSearch ? searchPublic : () => goTo({ stage: 'verify' })}
              disabled={publicSearch && (!captcha || view.pending)} label={publicSearch ? (view.pending ? 'Searching…' : 'Search Hall Ticket') : undefined}>
              {publicSearch && <HallTicketCaptcha key={captchaAttempt} onAnswer={setCaptcha} disabled={view.pending} />}
            </StudentSearchForm>
          </>
        )}
        {view.stage === 'verify' && <VerificationStep criteria={criteria} verified={!!view.verified} pending={view.pending} error={view.error}
          localOperator={localOperator} onVerify={verify}
          onSearch={() => { if (view.verified) search(view.proof); }} onEdit={() => goTo({ stage: 'search' })} />}
        {view.stage === 'results' && <StudentSearchResults result={view.result} loadingRef={view.loadingRef} error={view.error}
          onSelect={ref => select(view, ref)} onEdit={() => goTo({ stage: 'search' })} />}
        {view.stage === 'preview' && <HallTicketPreview ticket={view.ticket} canChangeStudent={view.previous.result.matches.length > 1}
          onChangeStudent={() => goTo(view.previous)} onReset={reset} onDownload={() => download(view)}
          pending={view.pending} error={view.error} />}
      </div>
    </>
  );
}
