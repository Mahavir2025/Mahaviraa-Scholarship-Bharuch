import { examOffice } from '../../lib/site-contact';
import HallTicketFlow from './HallTicketFlow';
import styles from './hall-ticket.module.css';

export default function HallTicketWorkspace({ demo, publicSearch, localOperator }: { demo: boolean; publicSearch?: boolean; localOperator?: boolean }) {
  const enabled = demo || publicSearch || localOperator;

  return (
    <section id="hall-ticket" className={styles.workspace} aria-labelledby="hall-ticket-title" tabIndex={-1}>
      <div className={styles.workspaceHeader}>
        {demo && <p className={styles.demoLabel}>Local demo <span>Fictional records</span></p>}
        <h3 id="hall-ticket-title">{enabled ? 'Download Your Hall Ticket' : 'Hall Tickets Coming Soon'}</h3>
        {enabled && <p>Enter your registered name or seat number to find your hall ticket.</p>}
      </div>
      {enabled ? (
        <HallTicketFlow demo={demo} publicSearch={publicSearch} localOperator={localOperator} />
      ) : (
        <div className={styles.comingSoon}>
          <span className={styles.comingSoonIcon} aria-hidden="true">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
            </svg>
          </span>
          <p id="hall-ticket-status">Hall tickets will appear here when Mahavir Classes releases them.</p>
        </div>
      )}
      <div className={styles.support}>
        <p><strong>Need help with your registration or ticket?</strong> Call the exam office.</p>
        <div>{examOffice.phones.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}</div>
      </div>
    </section>
  );
}
