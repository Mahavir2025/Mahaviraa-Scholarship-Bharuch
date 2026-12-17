import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { maxNameLength, maxSeatLength, validSeatNumber, validStudentName, type SearchFields } from '../../lib/hall-ticket.mjs';
import styles from './hall-ticket.module.css';

type Props = {
  criteria: SearchFields;
  onChange: (criteria: SearchFields) => void;
  onContinue: () => void;
  children?: ReactNode;
  disabled?: boolean;
  label?: string;
};

export default function StudentSearchForm({ criteria, onChange, onContinue, children, disabled, label = 'Find My Hall Ticket' }: Props) {
  const { name, seat } = criteria;
  const [submitted, setSubmitted] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const seatInput = useRef<HTMLInputElement>(null);
  const empty = !name.trim() && !seat.trim();
  const invalidName = !!name.trim() && !validStudentName(name);
  const invalidSeat = !!seat.trim() && !validSeatNumber(seat);
  const showNameError = submitted && invalidName;
  const showSeatError = submitted && invalidSeat;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (empty || disabled) return;
    if (invalidName || invalidSeat) {
      setSubmitted(true);
      (invalidName ? nameInput : seatInput).current?.focus();
      return;
    }
    onContinue();
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <noscript><p className={styles.fieldHint}>Enable JavaScript to search, or call the exam office below.</p></noscript>
      <div className={styles.field}>
        <label htmlFor="hall-student-name">Student Name</label>
        <input
          id="hall-student-name"
          ref={nameInput}
          type="text"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={maxNameLength}
          aria-invalid={showNameError || undefined}
          aria-describedby={showNameError ? 'hall-name-error hall-search-hint' : 'hall-search-hint'}
          value={name}
          onChange={event => onChange({ ...criteria, name: event.currentTarget.value })}
        />
        {showNameError && <p className={styles.fieldError} id="hall-name-error" role="alert">Enter at least three letters from the registered name. Use the spelling and punctuation on the registration.</p>}
      </div>
      <div className={styles.field}>
        <label htmlFor="hall-seat-number">Seat Number</label>
        <input
          id="hall-seat-number"
          ref={seatInput}
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={maxSeatLength}
          aria-invalid={showSeatError || undefined}
          aria-describedby={showSeatError ? 'hall-seat-error hall-search-hint' : 'hall-search-hint'}
          value={seat}
          onChange={event => onChange({ ...criteria, seat: event.currentTarget.value })}
        />
        {showSeatError && <p className={styles.fieldError} id="hall-seat-error" role="alert">Enter the full seat number using letters, digits or hyphens.</p>}
      </div>
      <p id="hall-search-hint" className={styles.fieldHint}>You can enter either one or both details.</p>
      {children}
      <div className={styles.actions}>
        <button className={styles.primary} type="submit" disabled={empty || disabled}>{label}</button>
      </div>
    </form>
  );
}
