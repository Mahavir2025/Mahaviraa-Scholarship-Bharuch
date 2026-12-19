import Link from 'next/link';
import { examOffice } from '../../lib/site-contact';
import ResultsFlow from './ResultsFlow';
import styles from './results.module.css';

export default function ResultsWorkspace({ open, demo, publication, embedded = false, unavailable = false }: {
  open: boolean; demo: boolean; publication?: 'provisional' | 'final'; embedded?: boolean; unavailable?: boolean;
}) {
  const Wrapper = embedded ? 'div' : 'main';
  const Heading = embedded ? 'h2' : 'h1';
  return (
    <Wrapper id={embedded ? 'results' : 'main'} className={embedded ? styles.embedded : styles.page}>
      <div className={styles.pageInner}>
        {!embedded && <Link href="/" className={styles.homeLink}>← Mahaviraa Scholarship</Link>}
        <section className={styles.workspace} aria-labelledby="results-title">
          <header className={styles.header}>
            <p className={styles.eyebrow}>MAHAVIR CLASSES · STUDENT SERVICES</p>
            <Heading id="results-title">{!open ? unavailable ? 'Results temporarily unavailable' : 'Results Coming Soon' : 'Result'}</Heading>
            <p lang="gu">{!open ? unavailable ? 'પરિણામ હાલમાં ઉપલબ્ધ નથી' : 'પરિણામ ટૂંક સમયમાં જાહેર થશે' : 'પરિણામ'}</p>
            <p>Find your registration and view your scholarship examination result.<br /><span lang="gu">તમારું નામ અથવા સીટ નંબર દાખલ કરીને પરિણામ જુઓ.</span></p>
          </header>
          {demo && <div className={styles.demo}><strong>Fictional preview</strong><span>Sample student records for local testing.</span></div>}
          {open ? <ResultsFlow key={publication} demo={demo} /> : <div className={styles.closed}>
            <span className={styles.closedIcon} aria-hidden="true">◷</span>
            <h2>Results are not available yet</h2>
            <p>Please check back after the next official update from Mahavir Classes.</p>
          </div>}
          <footer className={styles.support}>
            <p><strong>Need help finding your result?</strong> Contact the exam office.</p>
            <div>{examOffice.phones.map(phone => <a key={phone.href} href={phone.href}>{phone.label}</a>)}</div>
          </footer>
        </section>
        <p className={styles.pageNote}>MAHAVIRAA SCHOLARSHIP EXAMINATION</p>
      </div>
    </Wrapper>
  );
}
