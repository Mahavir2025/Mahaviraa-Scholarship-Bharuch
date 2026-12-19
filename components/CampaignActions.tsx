import type { ServiceActions } from '../lib/exam-lifecycle.mjs';
import type { PreparationKit } from '../lib/server/preparation-kit.mjs';
import AnswerKeysIcon from './AnswerKeysIcon';
import DownloadIcon from './DownloadIcon';
import PreparationKitLink from './PreparationKitLink';
import styles from './campaign-actions.module.css';

export function HallTicketAction({ available, emphasized, current, onClick }: {
  available: boolean; emphasized?: boolean; current?: boolean; onClick?: () => void;
}) {
  return (
    <a className={`${styles.action} ${available && emphasized ? styles.solid : styles.soft}`} href="#hall-ticket"
      aria-current={current ? 'location' : undefined} onClick={onClick}>
      {available ? <DownloadIcon /> : (
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 6.5h17v3a2.5 2.5 0 0 0 0 5v3h-17v-3a2.5 2.5 0 0 0 0-5v-3Z" />
          <path d="M14.5 8.7v1m0 1.8v1m0 1.8v1" />
        </svg>
      )}
      <span>{available ? 'Download Hall Ticket' : <>Hall Ticket{' '}<small>Coming Soon</small></>}</span>
    </a>
  );
}

export default function CampaignActions({ actions, preparationKit, className, header, active, onNavigate }: {
  actions: ServiceActions;
  preparationKit: PreparationKit | null;
  className: string;
  header?: boolean;
  active?: string;
  onNavigate?: () => void;
}) {
  const promoteKeys = actions.primary === 'answer-keys';
  const promoteHall = actions.primary === 'hall-ticket';
  const result = actions.results?.status === 'published' ? actions.results : null;
  const hallTicket = (
    <HallTicketAction available={actions.showHallTicket} emphasized={promoteHall}
      current={active === '#hall-ticket'} onClick={onNavigate} />
  );

  if (actions.primary === 'results' && result) return (
    <div className={className}>
      <a className={`${styles.action} ${styles.solid}`} href="/results" onClick={onNavigate}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 3h14v18H5zM8 8h8M8 12h5M8 16h3m4-1 2 2 3-4" />
        </svg>
        {result.label}
      </a>
      {!header && <>
        <a className={`${styles.action} ${styles.royal}`} href="#answer-keys" aria-describedby="answer-keys-status">Answer Keys <AnswerKeysIcon /></a>
        {hallTicket}
      </>}
    </div>
  );

  return (
    <div className={className}>
      {promoteKeys && (
        <a className={`${styles.action} ${styles.royal}`} href="#answer-keys" aria-describedby="answer-keys-status"
          aria-current={active === '#answer-keys' ? 'location' : undefined} onClick={onNavigate}>
          Answer Keys <AnswerKeysIcon />
        </a>
      )}
      {promoteHall && hallTicket}
      {preparationKit && (
        <PreparationKitLink kit={preparationKit} label={header ? preparationKit.title : `Get ${preparationKit.title}`}
          onClick={onNavigate} />
      )}
      {!promoteHall && (!promoteKeys || !preparationKit) && hallTicket}
    </div>
  );
}
