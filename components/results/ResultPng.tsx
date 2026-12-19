'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { Artwork, PublishedResult } from '../../lib/results/contracts.mjs';
import { createResultPng, resultFilename } from '../../lib/results/png.mjs';
import { resultsClient } from '../../lib/results-client';
import styles from './results.module.css';

export default function ResultPng({ result, artwork, selectedRef, details, onFindAnother }: {
  result: PublishedResult; artwork: Artwork; selectedRef: string; details: ReactNode; onFindAnother: () => void;
}) {
  const [image, setImage] = useState<{ key: string; url?: string; failed?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([result, artwork, selectedRef, attempt]);
  const ready = image?.key === key ? image : undefined;
  useEffect(() => {
    if (artwork.status !== 'available') return;
    const controller = new AbortController(); let url: string | undefined;
    resultsClient.artwork(selectedRef, artwork.revision, controller.signal)
      .then(template => createResultPng(result, artwork, template))
      .then(blob => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob); setImage({ key, url });
      }).catch(() => { if (!controller.signal.aborted) setImage({ key, failed: true }); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [key, artwork, result, selectedRef]);

  return (
    <>
      <div className={styles.scrollBody}>
        <div className={styles.previewLayout}>
          {details}
          <section className={styles.pngSection} aria-label="Result image and download">
            {artwork.status !== 'available' ? (
              <p className={styles.resultNotice}>The result image is not available yet.</p>
            ) : ready?.url ? (
              <figure className={styles.pngFrame}>
                {/* Preview, full-size view and download share one native-resolution PNG blob. */}
                <img src={ready.url} width={1414} height={2000} alt={`${artwork.sample ? 'SAMPLE: ' : artwork.localPreview ? 'NON-OFFICIAL: ' : ''}Result for ${result.name}, seat ${result.seat}`} />
                {artwork.sample && <figcaption>SAMPLE · Fictional result</figcaption>}
              </figure>
            ) : ready?.failed ? (
              <div role="alert" className={styles.error}>
                The result image could not be prepared. Your result details are available above.
                <button type="button" className={styles.backButton} onClick={() => setAttempt(value => value + 1)}>Retry image</button>
              </div>
            ) : <p className={styles.resultNotice} role="status">Preparing your result PNG…</p>}
          </section>
        </div>
      </div>
      <footer className={styles.dialogFooter}>
        {ready?.url && artwork.status === 'available' && (
          <a className={styles.downloadButton} href={ready.url} download={resultFilename(result, artwork.sample, artwork.localPreview)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
            </svg>
            <span>Download Result (PNG)<span lang="gu">પરિણામ ડાઉનલોડ કરો</span></span>
          </a>
        )}
        <div className={styles.previewActions}>
          {ready?.url && artwork.status === 'available' && (
            <a className={styles.secondaryAction} href={ready.url} target="_blank" rel="noopener noreferrer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg>
              Open Full-size PNG
            </a>
          )}
          <button type="button" className={styles.secondaryAction} onClick={onFindAnother}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
            Find Another Student
          </button>
        </div>
      </footer>
    </>
  );
}
