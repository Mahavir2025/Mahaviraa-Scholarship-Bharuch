import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { maxNameLength, maxSeatLength, validSeatNumber, validStudentName, type SearchFields, type SearchFilters } from '../../lib/hall-ticket.mjs';
import styles from './hall-ticket.module.css';

export type SearchMode = keyof SearchFields;

const modes = [
  { key: 'name', label: 'Search by Name' },
  { key: 'seat', label: 'Search by Seat Number' },
] as const;

type Props = {
  mode: SearchMode;
  value: string;
  onModeChange: (mode: SearchMode) => void;
  onChange: (value: string) => void;
  onContinue: () => void;
  filters: SearchFilters;
  onFilters: (filters: SearchFilters) => void;
  onRefine: () => void;
  children?: ReactNode;
  results?: ReactNode;
  pending?: boolean;
  disabled?: boolean;
  submitLabel: string;
};

export default function StudentSearchForm({
  mode, value, onModeChange, onChange, onContinue, filters, onFilters, onRefine, children, results, pending, disabled, submitLabel,
}: Props) {
  const id = useId();
  const [submitted, setSubmitted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const byName = mode === 'name';
  const valid = byName ? validStudentName(value) : validSeatNumber(value);
  const showError = submitted && !valid;
  const hint = byName ? 'Enter at least three letters from your registered name.'
    : 'Enter your full seat number, including any zeros at the start.';

  function activate(next: SearchMode) {
    if (pending || next === mode) return;
    setSubmitted(false);
    onModeChange(next);
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    const next = event.key === 'Home' ? 'name' : event.key === 'End' ? 'seat'
      : event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? (byName ? 'seat' : 'name') : null;
    if (!next || pending) return;
    event.preventDefault();
    activate(next);
    tabs.current?.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || pending || results) return;
    if (!valid) {
      setSubmitted(true);
      input.current?.focus();
      return;
    }
    onContinue();
  }

  return (
    <div>
      <div ref={tabs} className={styles.searchTabs} role="tablist" aria-label="Search method">
        {modes.map(({ key, label }) => (
          <button key={key} type="button" role="tab" id={`${id}-${key}`} data-mode={key}
            aria-controls={`${id}-${key}-panel`} aria-selected={mode === key} tabIndex={mode === key ? 0 : -1}
            aria-disabled={pending || undefined} onClick={() => activate(key)} onKeyDown={moveTab}>
            {label}
          </button>
        ))}
      </div>
      <form className={styles.form} onSubmit={submit} noValidate>
        <noscript><p className={styles.fieldHint}>Enable JavaScript to search, or call the exam office below.</p></noscript>
        {modes.map(({ key }) => (
          <div key={key} role="tabpanel" id={`${id}-${key}-panel`} aria-labelledby={`${id}-${key}`} hidden={mode !== key}>
            {mode === key && (
              <div className={styles.field}>
                <label htmlFor={`${id}-query`}>{byName ? 'Student name' : 'Seat number'}</label>
                <input id={`${id}-query`} ref={input} type="text" autoComplete="off"
                  autoCapitalize={byName ? 'words' : 'characters'} spellCheck={false} readOnly={pending}
                  maxLength={byName ? maxNameLength : maxSeatLength} aria-invalid={showError || undefined}
                  aria-describedby={`${id}-hint`} value={value} onChange={event => onChange(event.currentTarget.value)} />
                {results || (
                  <p id={`${id}-hint`} className={showError ? styles.fieldError : styles.fieldHint} role={showError ? 'alert' : undefined}>
                    {showError && !byName ? 'Use letters, digits or hyphens for the seat number.' : hint}
                  </p>
                )}
                {results && <span id={`${id}-hint`} className={styles.srOnly}>{hint}</span>}
              </div>
            )}
          </div>
        ))}
        {byName && !results && (
          <details className={styles.filters} open={filters.admissionStandard || filters.medium ? true : undefined}>
            <summary>Optional filters</summary>
            <div className={styles.filterFields}>
              <div className={styles.field}>
                <label htmlFor={`${id}-standard`}>Admission standard</label>
                <select id={`${id}-standard`} value={filters.admissionStandard ?? ''} disabled={pending}
                  onChange={event => onFilters({ ...filters, admissionStandard: event.currentTarget.value as SearchFilters['admissionStandard'] })}>
                  <option value="">Any standard</option>
                  <option value="9">Standard 9</option><option value="10">Standard 10</option><option value="11">Standard 11</option>
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor={`${id}-medium`}>Medium</label>
                <input id={`${id}-medium`} type="text" maxLength={120} placeholder="e.g. Gujarati" value={filters.medium ?? ''}
                  readOnly={pending} onChange={event => onFilters({ ...filters, medium: event.currentTarget.value })} />
              </div>
            </div>
          </details>
        )}
        {results && (
          <button className={styles.secondary} type="button" disabled={pending} onClick={() => {
            onRefine();
            requestAnimationFrame(() => input.current?.focus());
          }}>Refine search</button>
        )}
        {!results && (
          <>
            {children}
            <button className={styles.primary} type="submit" aria-disabled={disabled || pending || undefined}>
              {pending ? 'Searching…' : submitLabel}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
