import type { Ticket, UnavailableDownload } from '../../lib/hall-ticket.mjs';
import DownloadIcon from '../DownloadIcon';
import styles from './hall-ticket.module.css';

const downloadMessages: Record<UnavailableDownload, { title: string; text: string }> = {
  'not-released': { title: 'PDF not released', text: 'Official PDF downloads are disabled in the demo.' },
  'pdf-unavailable': { title: 'PDF unavailable', text: 'This fictional registration has no PDF attached. If an official ticket is missing, contact the exam office.' },
  'service-unavailable': { title: 'Download service temporarily unavailable', text: 'The demo ticket can still be reviewed. If this happens with an official ticket, try again later or contact the exam office.' },
};

const liveDownloadMessages: typeof downloadMessages = {
  'not-released': { title: 'PDF not released', text: 'The exam office will make the official PDF available after release.' },
  'pdf-unavailable': { title: 'PDF unavailable', text: 'Contact the exam office if an official ticket is missing.' },
  'service-unavailable': { title: 'Download service temporarily unavailable', text: 'Try again later or contact the exam office.' },
};

const examDateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });

export default function HallTicketPreview({ ticket, canChangeStudent, onChangeStudent, onReset, onDownload, pending, error }: {
  ticket: Ticket;
  canChangeStudent: boolean;
  onChangeStudent: () => void;
  onReset: () => void;
  onDownload: () => void;
  pending?: 'download' | 'reset';
  error?: string;
}) {
  const download = ticket.download;
  const messages = ticket.sample ? downloadMessages : liveDownloadMessages;
  const message = download.status === 'available' ? null : messages[download.status];

  return (
    <>
      <article className={styles.preview} aria-labelledby="hall-preview-exam">
        <header className={styles.previewHeader}>
          <h5 id="hall-preview-exam">Mahaviraa Scholarship Exam</h5>
          <span>2027–28</span>
        </header>
        {ticket.sample && <p className={styles.sampleMark}>Sample — Not valid for examination</p>}
        <dl className={styles.ticketDetails}>
          <div className={styles.ticketName}><dt>Student name</dt><dd>{ticket.name}</dd></div>
          <div className={styles.seat}><dt>Seat number</dt><dd>{ticket.seat}</dd></div>
          <div><dt>Admission standard</dt><dd>Std. {ticket.admissionStandard} <small>Currently in Std. {ticket.currentStandard}</small></dd></div>
          <div><dt>Medium</dt><dd>{ticket.medium}</dd></div>
          {ticket.stream && <div><dt>Stream</dt><dd>{ticket.stream}</dd></div>}
          <div><dt>Examination date</dt><dd><time dateTime={ticket.examDate}>{examDateFormat.format(new Date(ticket.examDate))}</time></dd></div>
          <div><dt>Examination centre</dt><dd>{ticket.centre}</dd></div>
        </dl>
      </article>
      <div className={styles.downloadArea}>
        {download.status === 'available' ? (
          <button className={styles.primary} type="button" aria-disabled={pending ? true : undefined} onClick={onDownload}>
            <DownloadIcon /> {pending === 'download' ? 'Checking PDF…' : 'Download Hall Ticket PDF'}
          </button>
        ) : (
          <button className={styles.primary} type="button" disabled aria-describedby="hall-download-note"><DownloadIcon /> Download Hall Ticket PDF</button>
        )}
        {message && <p id="hall-download-note" className={styles.downloadNote}><strong>{message.title}</strong> {message.text}</p>}
        {error && <p className={styles.feedback} role="alert">{error}</p>}
      </div>
      <div className={styles.actions}>
        <button className={styles.secondary} type="button" aria-disabled={pending ? true : undefined} onClick={onReset}>
          {pending === 'reset' ? 'Resetting…' : 'Find another student'}
        </button>
        {canChangeStudent && <button className={styles.secondary} type="button" onClick={onChangeStudent}>Back to matches</button>}
      </div>
    </>
  );
}
