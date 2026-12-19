'use client';

import Image from 'next/image';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import styles from '../app/landing.module.css';
import type { ServiceActions } from '../lib/exam-lifecycle.mjs';
import type { PreparationKit } from '../lib/server/preparation-kit.mjs';
import CampaignActions from './CampaignActions';

const links = [
  { href: '#main', label: 'Home' },
  { href: '#hall-ticket', label: 'Hall Ticket' },
  { href: '#answer-keys', label: 'Answer Keys' },
  { href: '/results', label: 'Results' },
];

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function currentHash() {
  const hash = window.location.hash;
  return hash === '#answer-key' ? '#answer-keys' : hash || '#main';
}

export default function SiteHeader({ primary, showHallTicket, results, preparationKit }: ServiceActions & { preparationKit: PreparationKit | null }) {
  const active = useSyncExternalStore(subscribeToHash, currentHash, () => '#main');
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }

    document.addEventListener('pointerdown', closeOutside);
    const element = header.current;
    const observer = new ResizeObserver(() => {
      if (element) document.documentElement.style.setProperty('--landing-header-measured', `${element.offsetHeight}px`);
    });
    if (element) observer.observe(element);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      observer.disconnect();
      document.documentElement.style.removeProperty('--landing-header-measured');
    };
  }, []);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  const promoteKeys = primary === 'answer-keys';
  const promoteResults = primary === 'results';
  const sections = links.filter(({ href }) =>
    (href !== '#hall-ticket' || promoteResults || (promoteKeys && !!preparationKit)) &&
    (href !== '#answer-keys' || !promoteKeys) && (href !== '/results' || !promoteResults));
  const navigationLinks = <>
    {sections.map(({ href, label }) => (
      <a key={href} href={href} aria-current={active === href ? 'location' : undefined} onClick={closeMenu}
        aria-describedby={href === '#answer-keys' ? 'answer-keys-status' : href === '#hall-ticket' && !showHallTicket ? 'hall-ticket-status' : undefined}>
        {label}
      </a>
    ))}
    <a href="#contact" aria-current={active === '#contact' ? 'location' : undefined} onClick={closeMenu}>Contact</a>
  </>;

  return (
    <header className={styles.header} ref={header}>
      <div className={`${styles.frame} ${styles.headerInner}`}>
        <a className={styles.brand} href="#main" onClick={closeMenu}>
          <Image src="/mahavir-logo.webp" alt="" width={50} height={50} />
          <span><strong>Mahavir Classes</strong><small>Mine of Confidence</small></span>
        </a>

        <nav className={styles.desktopNav} aria-label="Main navigation">
          {navigationLinks}
        </nav>

        <details
          className={styles.mobileMenu}
          ref={menu}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && menu.current?.open) {
              closeMenu();
              summary.current?.focus();
            }
          }}
        >
          <summary ref={summary}>
            <span>Menu</span>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <path className={styles.menuLines} d="M4 8h16M4 16h16" />
              <path className={styles.closeLines} d="m6 6 12 12M18 6 6 18" />
            </svg>
          </summary>
          <nav className={styles.mobilePanel} aria-label="Main navigation">
            {navigationLinks}
          </nav>
        </details>

        <CampaignActions actions={{ primary, showHallTicket, results }} preparationKit={preparationKit} className={styles.headerActions}
          header active={active} onNavigate={closeMenu} />
      </div>
    </header>
  );
}
