import Image from 'next/image';
import type { Ticket, UnavailableDownload } from '../../lib/hall-ticket.mjs';
import DownloadIcon from '../DownloadIcon';
import styles from './hall-ticket.module.css';

const downloadMessages: Record<UnavailableDownload, string> = {
  'not-released': 'The exam office has not released the official PDF yet.',
  'pdf-unavailable': 'The official PDF is unavailable. Contact the exam office for help.',
  'service-unavailable': 'The PDF service is temporarily unavailable. Try again later.',
};

const examDateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

export default function HallTicketPreview({ ticket, onBack, onPdf, pending, error }: {
  ticket: Ticket;
  onBack: () => void;
  onPdf: (action: 'download' | 'preview') => void;
  pending?: 'download' | 'preview';
  error?: string;
}) {
  const status = ticket.download.status;
  const unavailable = status !== 'available';

  return (
    <>
      <button className={styles.backLink} type="button" disabled={!!pending} onClick={onBack}>
        <span aria-hidden="true">←</span> Back to Search
      </button>
      <article className={styles.preview} aria-labelledby="hall-preview-title">
        <header className={styles.previewHeader}>
          <Image src="/mahavir-logo.webp" alt="" width={44} height={44} className={styles.ticketLogo} />
          <div>
            <p>Mahaviraa Scholarship Exam</p>
            <h4 id="hall-preview-title" tabIndex={-1}>Examination Hall Ticket</h4>
          </div>
        </header>
        {ticket.sample && <p className={styles.sampleMark}>Sample · Not valid for examination</p>}
        <dl className={styles.ticketDetails}>
          <div className={styles.ticketName}><dt>Student name</dt><dd>{ticket.name}</dd></div>
          <div className={styles.seat}><dt>Seat number</dt><dd>{ticket.seat}</dd></div>
          <div><dt>Admission standard</dt><dd>Std. {ticket.admissionStandard}</dd></div>
          <div><dt>Medium</dt><dd>{ticket.medium}</dd></div>
          <div><dt>Exam date</dt><dd><time dateTime={ticket.examDate}>{examDateFormat.format(new Date(ticket.examDate))}</time></dd></div>
          <div><dt>Classroom</dt><dd>{ticket.classroom || 'Awaiting confirmation'}</dd></div>
          <div className={styles.ticketVenue}><dt>Examination venue</dt><dd>{ticket.venue || 'Awaiting confirmation'}</dd></div>
        </dl>
      </article>
      <div className={styles.downloadArea}>
        <div className={styles.pdfActions}>
          <button className={styles.primary} type="button" disabled={unavailable} aria-disabled={!!pending || undefined}
            aria-describedby={unavailable ? 'hall-download-note' : undefined} onClick={() => onPdf('download')}>
            <DownloadIcon />
            <span>Download Hall Ticket PDF<small lang="gu">હોલ ટિકિટ ડાઉનલોડ કરો</small></span>
          </button>
          <button className={styles.secondary} type="button" disabled={unavailable} aria-disabled={!!pending || undefined}
            aria-describedby={unavailable ? 'hall-download-note' : undefined} onClick={() => onPdf('preview')}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
              <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" />
            </svg>
            <span>Preview Hall Ticket<small lang="gu">હોલ ટિકિટ જુઓ</small></span>
          </button>
        </div>
        {unavailable && <p id="hall-download-note" className={styles.downloadNote}>
          {ticket.sample ? 'PDF actions are unavailable for this fictional ticket.' : downloadMessages[status]}
        </p>}
        {pending && <p className={styles.downloadNote} aria-hidden="true">Checking the official PDF…</p>}
        {error && <p className={styles.feedback} role="alert">{error}</p>}
      </div>
    </>
  );
}
