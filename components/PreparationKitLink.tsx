import type { PreparationKit } from '../lib/server/preparation-kit.mjs';
import styles from './campaign-actions.module.css';

export default function PreparationKitLink({ kit, label = kit.title, className, emphasized = false, onClick }: {
  kit: PreparationKit;
  label?: string;
  className?: string;
  emphasized?: boolean;
  onClick?: () => void;
}) {
  return (
    <a className={`${styles.action} ${emphasized ? styles.solid : styles.soft}${className ? ` ${className}` : ''}`} href={kit.href} target="_blank" rel="noopener noreferrer"
      aria-label={`${label} (opens in Google Drive in a new tab)`} onClick={onClick}>
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 6.2C9.4 4.2 6.1 4 3.3 5.2v12.7c2.8-1 6-.7 8.7 1.1 2.7-1.8 5.9-2.1 8.7-1.1V5.2c-2.8-1.2-6.1-1-8.7 1ZM12 6.2V19M6.5 8.8c1.1-.1 2 .1 3 .6m5 0c1-.5 1.9-.7 3-.6" />
      </svg>
      <span>{label}</span>
      <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 6h8v8m0-8L6 18" />
      </svg>
    </a>
  );
}
