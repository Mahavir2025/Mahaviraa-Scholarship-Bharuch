import 'server-only';
import { examDate, type ExamPhase } from '../../lib/exam-lifecycle.mjs';
import type { AnswerKeyRow, AnswerKeysView } from '../../lib/server/answer-keys.mjs';
import styles from './answer-keys.module.css';

const icons = {
  document: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v2H3m0-4v12h18v-8',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm3-2v4m8-4v4M4 10h16m-11 5h1m4 0h1',
  external: 'M14 4h6v6m0-6-9 9m7 0v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6',
  download: 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4',
};

function Icon({ name, size = 18 }: { name: keyof typeof icons; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

const stateCopy = {
  unreleased: {
    status: 'Awaiting publication',
    title: 'Answer keys coming soon',
    detail: 'Mahavir Classes will publish the official answer keys here after the examination.',
  },
  released: {
    status: 'Published',
    title: null,
    detail: 'Choose the document that matches your exam paper.',
  },
  partial: {
    status: 'Partially published',
    title: 'Some answer keys are available',
    detail: 'Choose a published document below. Check back for the remaining answer keys.',
  },
  unavailable: {
    status: 'Temporarily unavailable',
    title: 'Answer keys are unavailable',
    detail: 'Please check back later for the official documents.',
  },
};

const publicationDate = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: examDate.zone,
});

function ResourceList({ rows, status }: Pick<AnswerKeysView, 'rows' | 'status'>) {
  if (!rows.length) return null;

  const title = status === 'unreleased' ? 'Expected categories' : 'Resource listing';
  const singleFolder = status === 'released' && rows.length === 1 && rows[0].status === 'released' && rows[0].kind === 'drive-folder';
  return (
    <div className={styles.listing}>
      {!singleFolder && <h4 id="answer-key-list-title">{title}</h4>}
      <ul className={styles.resources} role="list" aria-label={singleFolder ? title : undefined} aria-labelledby={singleFolder ? undefined : 'answer-key-list-title'}>
        {rows.map((row, index) => <ResourceItem key={index} row={row} />)}
      </ul>
    </div>
  );
}

function ResourceItem({ row }: { row: AnswerKeyRow }) {
  if (row.status !== 'released') {
    return (
      <li className={styles.pendingRow}>
        <strong>{row.title}</strong>
        <span>{row.status === 'unavailable' ? 'Unavailable' : 'Not published'}</span>
      </li>
    );
  }

  const folder = row.kind === 'drive-folder';
  const download = row.action === 'Download PDF';
  const metadata = [folder ? 'Google Drive folder' : 'PDF · Google Drive', ...row.metadata];
  return (
    <li className={styles.availableRow} data-kind={row.kind}>
      <div className={styles.resourceLabel}>
        <Icon name={folder ? 'folder' : 'document'} size={20} />
        <div>
          <strong>{row.title}</strong>
          <p>{metadata.join(' · ')}</p>
          {row.publishedAt && <p>Published <time dateTime={row.publishedAt}>{publicationDate.format(new Date(row.publishedAt))} IST</time></p>}
        </div>
      </div>
      <a className={styles.resourceLink} href={row.href} target={download ? undefined : '_blank'} rel="noopener noreferrer">
        {row.action}<span className={styles.visuallyHidden}> for {row.title}{download ? '' : ' (opens in a new tab)'}</span>
        <Icon name={download ? 'download' : 'external'} size={15} />
      </a>
    </li>
  );
}

function ClarificationSection({ clarification }: Pick<AnswerKeysView, 'clarification'>) {
  const clarificationCopy = {
    released: 'Use the official Google Form to ask about an answer.',
    unavailable: 'The clarification form is temporarily unavailable. Please check again later.',
    unreleased: 'Clarification submissions are not open yet.',
    closed: 'Clarification submissions have closed.',
  };
  return (
    <section className={styles.clarification} aria-labelledby="answer-key-clarification-title">
      <div>
        <h4 id="answer-key-clarification-title">Have a question about an answer?</h4>
        <p>{clarificationCopy[clarification.status]}</p>
      </div>
      {clarification.status === 'released' && (
        <a className={styles.clarificationLink} href={clarification.href} target="_blank" rel="noopener noreferrer">
          Submit Clarification<span className={styles.visuallyHidden}> (opens in a new tab)</span>
          <Icon name="external" size={15} />
        </a>
      )}
    </section>
  );
}

export default function AnswerKeysSection({ view, phase }: { view: AnswerKeysView; phase: ExamPhase }) {
  const copy = stateCopy[view.status];
  const onlyResource = view.rows.length === 1 ? view.rows[0] : undefined;
  const isPostDate = phase === 'EXAM_COMPLETED' || phase === 'EXAM_DATE_PASSED';
  const detail = onlyResource?.status === 'released' && onlyResource.kind === 'drive-folder'
    ? 'Open the official folder to find your exam paper.' : view.status === 'unreleased' && isPostDate
      ? 'Official answer keys will appear here once Mahavir Classes publishes them.' : copy.detail;

  return (
    <section className={styles.workspace} id="answer-keys" aria-labelledby="answer-keys-title" tabIndex={-1}>
      <span className={styles.legacyAnchor} id="answer-key" aria-hidden="true" />
      <header className={styles.heading}>
        <div className={styles.headingIcon}><Icon name="document" size={24} /></div>
        <h3 id="answer-keys-title">Official Answer Keys</h3>
      </header>
      <div className={styles.content} data-state={view.status}>
        <div className={styles.notice} data-state={view.status}>
          <p className={styles.status} id="answer-keys-status" aria-live="polite"><span aria-hidden="true" />{copy.status}</p>
          {copy.title && <h4>{copy.title}</h4>}
          <p>{detail}</p>
          {view.status === 'unreleased' && <div className={styles.examDate}>
            <Icon name="calendar" />
            <div><span>Examination date</span><time dateTime={examDate.iso}>{examDate.label} <span>· {examDate.weekday}</span></time></div>
          </div>}
        </div>
        <ResourceList rows={view.rows} status={view.status} />
      </div>
      <ClarificationSection clarification={view.clarification} />
    </section>
  );
}
