'use client';

import { useEffect, useRef, useState } from 'react';
import { hallTicketClient, HallTicketRequestError, type PdfLinks } from '../lib/hall-ticket-client';
import type { SearchFields, SearchFilters, SearchResult, Ticket } from '../lib/hall-ticket.mjs';
import HallTicketCaptcha, { type CaptchaAnswer } from './hall-ticket/HallTicketCaptcha';
import StudentSearchForm, { type SearchMode } from './hall-ticket/StudentSearchForm';
import VerificationStep from './hall-ticket/VerificationStep';
import StudentSearchResults from './hall-ticket/StudentSearchResults';
import HallTicketPreview from './hall-ticket/HallTicketPreview';
import HallTicketPdfViewer from './hall-ticket/HallTicketPdfViewer';
import styles from './hall-ticket/hall-ticket.module.css';

type Verification = { stage: 'verify'; verified?: boolean; proof?: string; pending?: 'verify' | 'search'; error?: string };
type Results = { stage: 'results'; proof?: string; result: SearchResult; loadingRef?: string; error?: string };
type DocumentAction = 'download' | 'preview';
type Preview = { stage: 'preview'; ticket: Ticket; previous: Results; pending?: DocumentAction; viewer?: PdfLinks; error?: string };
type View = { stage: 'search'; pending?: boolean; error?: string } | Verification | Results | Preview;

function messageFor(error: unknown, fallback: string) {
  if (!(error instanceof HallTicketRequestError)) return fallback;
  switch (error.code) {
    case 'CAPTCHA_EXPIRED': return 'The code expired or was already used. Enter the new code to retry.';
    case 'CAPTCHA_FAILED': return 'The code did not match. Enter the new code to retry.';
    case 'TOO_MANY_REQUESTS': return 'Too many requests. Wait a moment and try again.';
    case 'ACCESS_DENIED': return 'Access is unavailable. Contact the exam office for help.';
    case 'INVALID_INPUT': return 'Check your search details and try again.';
    case 'SEARCH_UPGRADE_REQUIRED': return 'Filters are temporarily unavailable. Clear them or search by seat number.';
    case 'SEARCH_CHANGED': return 'This selection is out of date. Search again to continue.';
    case 'TICKET_UNAVAILABLE': return 'This ticket is unavailable. Contact the exam office for help.';
    case 'NOT_RELEASED': return 'The exam office has not released this PDF yet.';
    case 'PDF_UNAVAILABLE': return 'The official PDF is unavailable. Contact the exam office for help.';
    default: return fallback;
  }
}

export default function HallTicket({ demo, publicSearch, localOperator }: { demo: boolean; publicSearch?: boolean; localOperator?: boolean }) {
  const [mode, setMode] = useState<SearchMode>('name');
  const [queries, setQueries] = useState<SearchFields>({ name: '', seat: '' });
  const [filters, setFilters] = useState<SearchFilters>({});
  const [view, setView] = useState<View>({ stage: 'search' });
  const [captcha, setCaptcha] = useState<CaptchaAnswer | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [refining, setRefining] = useState(false);
  const request = useRef<AbortController | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const previousStage = useRef<View['stage']>('search');
  const criteria = mode === 'name' ? { name: queries.name, seat: '', ...filters } : { name: '', seat: queries.seat };

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    const previous = previousStage.current;
    if (view.stage === previous) return;
    previousStage.current = view.stage;
    if (view.stage === 'search' && previous === 'results' && stage.current?.contains(document.activeElement)) return;
    const target = stage.current?.querySelector<HTMLElement>(
      view.stage === 'preview' || view.stage === 'verify' ? 'h4'
        : view.stage === 'results' && previous !== 'preview' ? '[aria-label="Search results"]'
          : '[role="tab"][aria-selected="true"]',
    );
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [view.stage]);

  function goTo(next: View) {
    request.current?.abort();
    request.current = null;
    setView(next);
  }

  function refine() {
    setCaptcha(null);
    setRefining(true);
    goTo({ stage: 'search' });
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

  function recoverVerification(error: unknown): View | null {
    if (!(error instanceof HallTicketRequestError) ||
        !['VERIFICATION_EXPIRED', 'VERIFICATION_REQUIRED', 'SEARCH_CHANGED'].includes(error.code)) return null;
    const retry = publicSearch ? 'Enter a new code to search again.' : 'Verify again to continue.';
    return { stage: publicSearch ? 'search' : 'verify', error: `Your search session ended. ${retry}` };
  }

  function verify() {
    void perform({ stage: 'verify', pending: 'verify' }, hallTicketClient.verify,
      ({ proof, verified }) => {
        if (demo ? !proof : verified !== true) throw new HallTicketRequestError('UNAVAILABLE');
        return { stage: 'verify', proof, verified: true };
      },
      error => ({ stage: 'verify', error: messageFor(error, 'Verification is temporarily unavailable. Try again in a moment.') }));
  }

  async function findRegistration(signal: AbortSignal, proof?: string, answer?: CaptchaAnswer): Promise<View> {
    const result = await hallTicketClient.search(criteria, proof, signal, answer);
    const results: Results = { stage: 'results', proof, result };
    if (mode === 'name' || result.matches.length !== 1) return results;

    try {
      const { ticket } = await hallTicketClient.ticket(result.matches[0].ref, proof, signal);
      return { stage: 'preview', ticket, previous: results };
    } catch (error) {
      return recoverVerification(error) ?? {
        ...results, error: messageFor(error, 'The ticket could not be opened. Select the registration to retry.'),
      };
    }
  }

  function searchVerified(proof?: string) {
    void perform({ stage: 'verify', verified: true, proof, pending: 'search' },
      signal => findRegistration(signal, proof), result => result,
      error => recoverVerification(error) ?? {
        stage: 'verify', verified: true, proof, error: messageFor(error, 'Search is temporarily unavailable. Try again in a moment.'),
      });
  }

  function searchPublic() {
    if (!captcha) return;
    void perform({ stage: 'search', pending: true }, signal => findRegistration(signal, undefined, captcha), result => {
      setCaptcha(null);
      setRefining(false);
      return result;
    }, error => {
      setCaptcha(null);
      setCaptchaAttempt(value => value + 1);
      return { stage: 'search', error: messageFor(error, 'Search is temporarily unavailable. Enter the new code to retry.') };
    });
  }

  function select(results: Results, ref: string) {
    const { proof, result } = results;
    void perform({ stage: 'results', proof, result, loadingRef: ref }, signal => hallTicketClient.ticket(ref, proof, signal),
      ({ ticket }) => ({ stage: 'preview', ticket, previous: { stage: 'results', proof, result } }),
      error => recoverVerification(error) ?? {
        stage: 'results', proof, result, error: messageFor(error, 'The ticket could not be opened. Select the registration to retry.'),
      });
  }

  function openPdf(preview: Preview, action: DocumentAction) {
    const document = preview.ticket.download;
    if (document.status !== 'available' || request.current) return;

    void perform({ ...preview, pending: action, error: undefined }, signal => hallTicketClient.pdfLinks(document.href, signal),
      links => {
        if (action === 'preview') return { ...preview, viewer: links, error: undefined };
        const link = window.document.createElement('a');
        link.href = links.download;
        link.rel = 'noreferrer';
        window.document.body.append(link);
        link.click();
        link.remove();
        return { ...preview, error: undefined };
      },
      error => recoverVerification(error) ?? {
        ...preview, error: messageFor(error, 'The PDF could not be opened. Try again in a moment.'),
      });
  }

  const results = view.stage === 'results' ? view : null;
  const searching = (view.stage === 'search' && view.pending) || (view.stage === 'verify' && view.pending === 'search');
  let announcement = '';
  if (searching) announcement = 'Searching registrations.';
  else if (view.stage === 'verify' && view.pending) announcement = 'Verifying.';
  else if (results) {
    announcement = results.loadingRef ? 'Opening hall ticket.'
      : results.result.truncated ? (results.result.matches.length ? `Showing the ${results.result.matches.length} closest matches.` : 'Try a more specific search.')
      : results.result.matches.length === 0 ? 'No matching student.'
      : results.result.matches.length === 1 ? 'One matching registration.' : `${results.result.matches.length} matching registrations.`;
  } else if (view.stage === 'preview') {
    announcement = view.pending ? 'Checking the official PDF.' : 'Hall ticket details loaded.';
  }

  return (
    <div className={styles.stage} ref={stage}>
      <p className={styles.srOnly} role="status">{announcement}</p>
      {(view.stage === 'search' || results) && (
        <StudentSearchForm mode={mode} value={queries[mode]} onModeChange={next => {
          setMode(next);
          if (results) refine();
          else if (view.error) goTo({ stage: 'search' });
        }} onChange={value => {
          setQueries(previous => ({ ...previous, [mode]: value }));
          if (results) refine();
          else if (view.error) goTo({ stage: 'search' });
        }} onContinue={publicSearch ? searchPublic : () => goTo({ stage: 'verify' })}
          filters={filters} onFilters={setFilters} onRefine={refine}
          pending={!!searching || !!results?.loadingRef} disabled={publicSearch && !captcha}
          submitLabel="Find My Hall Ticket"
          results={results && <StudentSearchResults byName={mode === 'name'} result={results.result}
            loadingRef={results.loadingRef} error={results.error} onSelect={ref => select(results, ref)} />}>
          {view.error && !results && <p className={styles.feedback} role="alert">{view.error}</p>}
          {publicSearch && <HallTicketCaptcha key={captchaAttempt} onAnswer={setCaptcha} disabled={!!searching} fresh={refining} />}
        </StudentSearchForm>
      )}
      {view.stage === 'verify' && (
        <>
          <h4 className={styles.stageHeading} tabIndex={-1}>Verify before searching</h4>
          <VerificationStep criteria={criteria} verified={!!view.verified} pending={view.pending} error={view.error}
            localOperator={localOperator} onVerify={verify} onSearch={() => { if (view.verified) searchVerified(view.proof); }}
            onEdit={() => goTo({ stage: 'search' })} />
        </>
      )}
      {view.stage === 'preview' && (
        <>
          <HallTicketPreview ticket={view.ticket} onBack={() => goTo(view.previous)}
            onPdf={action => openPdf(view, action)} pending={view.pending} error={view.viewer ? undefined : view.error} />
          {view.viewer && <HallTicketPdfViewer links={view.viewer} downloading={view.pending === 'download'} error={view.error}
            onDownload={() => openPdf(view, 'download')} onClose={() => goTo({ ...view, viewer: undefined, pending: undefined, error: undefined })} />}
        </>
      )}
    </div>
  );
}
