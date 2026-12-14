import { useRef, useState, type FormEvent } from 'react';
import { maxNameLength, media, streams, transitions, validStudentName, type Criteria, type Filters } from '../../lib/hall-ticket.mjs';
import styles from './hall-ticket.module.css';

type Props = {
  demo: boolean;
  criteria: Criteria;
  onChange: (criteria: Criteria) => void;
  onContinue: () => void;
};

export default function StudentSearchForm({ demo, criteria, onChange, onContinue }: Props) {
  const { name, filters } = criteria;
  const [invalidName, setInvalidName] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validStudentName(name)) {
      setInvalidName(true);
      nameInput.current?.focus();
      return;
    }
    onContinue();
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <noscript><p className={styles.fieldHint}>Enable JavaScript to search, or call the exam office below.</p></noscript>
      <div className={styles.field}>
        <label htmlFor="hall-student-name">Student name</label>
        <input
          id="hall-student-name"
          ref={nameInput}
          type="text"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          required
          maxLength={maxNameLength}
          aria-invalid={invalidName || undefined}
          aria-describedby={invalidName ? 'hall-name-error hall-name-hint' : 'hall-name-hint'}
          value={name}
          onChange={event => {
            onChange({ ...criteria, name: event.currentTarget.value });
            setInvalidName(false);
          }}
        />
        {invalidName && <p className={styles.fieldError} id="hall-name-error" role="alert">Enter at least 3 characters from the registered student name.</p>}
        <p id="hall-name-hint" className={styles.fieldHint}>{demo ? <>Try <strong>Mira</strong> to see multiple fictional registrations.</> : 'Use the name from your exam registration.'}</p>
      </div>

      <fieldset className={styles.filters}>
        <legend>Academic filters <span>Optional</span></legend>
        <div className={styles.filterGrid}>
          <div className={styles.field}>
            <label htmlFor="hall-admission-standard">Admission standard</label>
            <select
              id="hall-admission-standard"
              value={filters.admissionStandard}
              onChange={event => onChange({ ...criteria, filters: { ...filters, admissionStandard: event.currentTarget.value as Filters['admissionStandard'], stream: '' } })}
            >
              <option value="">All admission standards</option>
              {transitions.map(({ currentStandard, admissionStandard }) => (
                <option key={admissionStandard} value={admissionStandard}>Std. {admissionStandard} | Currently in Std. {currentStandard}</option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="hall-medium">Medium</label>
            <select id="hall-medium" value={filters.medium} onChange={event => onChange({ ...criteria, filters: { ...filters, medium: event.currentTarget.value as Filters['medium'] } })}>
              <option value="">All mediums</option>
              {media.map(medium => <option key={medium}>{medium}</option>)}
            </select>
          </div>
          {filters.admissionStandard === '11' && (
            <div className={styles.field}>
              <label htmlFor="hall-stream">Stream for Std. 11</label>
              <select id="hall-stream" value={filters.stream} onChange={event => onChange({ ...criteria, filters: { ...filters, stream: event.currentTarget.value as Filters['stream'] } })}>
                <option value="">All streams</option>
                {streams.map(stream => <option key={stream}>{stream}</option>)}
              </select>
            </div>
          )}
        </div>
      </fieldset>

      <div className={styles.actions}>
        <button className={styles.primary} type="submit">Continue to verification <span aria-hidden="true">→</span></button>
      </div>
    </form>
  );
}
