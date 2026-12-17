import { useId, useLayoutEffect, useRef } from 'react';
import type { PdfLinks } from '../../lib/hall-ticket-client';
import DownloadIcon from '../DownloadIcon';
import styles from './hall-ticket.module.css';

export default function HallTicketPdfViewer({ links, downloading, error, onDownload, onClose }: {
  links: PdfLinks;
  downloading: boolean;
  error?: string;
  onDownload: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    back.current?.focus();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialog} className={styles.pdfViewer} aria-labelledby={id}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className={styles.viewerToolbar}>
        <button ref={back} className={styles.secondary} type="button" onClick={onClose}>
          <span className={styles.viewerBack}>← Back</span><span className={styles.viewerClose}>Close</span>
        </button>
        <h5 id={id}>Hall Ticket PDF</h5>
        <button className={styles.primary} type="button" disabled={downloading} onClick={onDownload}>
          <DownloadIcon /> {downloading ? 'Checking…' : 'Download PDF'}
        </button>
      </div>
      <div className={styles.viewerHelp}>
        <p>Can’t see the PDF? <a href={links.preview} rel="noreferrer">Open in Google Drive</a></p>
        {error && <p className={styles.feedback} role="alert">{error}</p>}
      </div>
      <iframe src={links.viewer} title="Official Hall Ticket PDF from Google Drive" referrerPolicy="no-referrer" />
    </dialog>
  );
}
