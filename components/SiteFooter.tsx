import { examOffice } from '../lib/site-contact';
import type { ServiceActions } from '../lib/exam-lifecycle.mjs';
import type { PreparationKit } from '../lib/server/preparation-kit.mjs';
import CampaignActions from './CampaignActions';
import styles from './site-footer.module.css';

export default function SiteFooter({ actions, preparationKit }: { actions: ServiceActions; preparationKit: PreparationKit | null }) {
  const result = actions.results;
  const published = result?.status === 'published';
  return (
    <footer className={`container ${styles.footer}`} aria-labelledby="contact-title">
      {(preparationKit || actions.showHallTicket || result) && (
        <section className={styles.campaign} aria-labelledby="footer-preparation-title">
          <h2 id="footer-preparation-title">{published ? 'Your Result is ready'
            : result?.status === 'coming-soon' ? 'Results Coming Soon' : result?.status === 'unavailable' ? 'Results temporarily unavailable'
              : actions.showHallTicket ? 'Get ready for exam day' : 'Ready for your next chapter?'}</h2>
          {result ? <p>{published ? 'Find your registration and view your scholarship examination result.'
            : 'Please check back for an official update. You can still access other examination resources.'}</p>
            : preparationKit && <p>Start preparing with study material from Mahavir Classes.</p>}
          <CampaignActions actions={actions} preparationKit={preparationKit} className={styles.campaignActions} />
        </section>
      )}
      <div id="contact" className={styles.details} tabIndex={-1}>
        <div>
          <p className={styles.eyebrow}>Exam support</p>
          <h2 id="contact-title">{examOffice.name}</h2>
          <address>{examOffice.address}</address>
          <a className={styles.directions} href={examOffice.directions} target="_blank" rel="noopener noreferrer"
            aria-label="Get directions to Mahavir Classes on Google Maps (opens in a new tab)">
            Get directions <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div>
          <h3>Call the exam office</h3>
          <div className={styles.phones}>
            {examOffice.phones.map(({ href, label }) => <a href={href} key={href}>{label}</a>)}
          </div>
        </div>
      </div>
      <div className={styles.bottom}>
        <p>© 2026 Mahavir Classes <span>Mahaviraa Scholarship Exam 2027–28</span></p>
        <nav aria-label="Exam services">
          <a href="#hall-ticket">{actions.showHallTicket ? 'Download Hall Ticket' : 'Hall Ticket'}</a>
          <a href="#answer-keys">Answer Keys</a>
          <a href="/results">Results</a>
        </nav>
      </div>
    </footer>
  );
}
