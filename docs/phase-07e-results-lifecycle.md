# Phase 07E — Homepage Results lifecycle

The homepage, navbar and footer now link to `/results`. All public result decisions come from the same validated server publication state used by the Results API and page. No spreadsheet, deployed Apps Script, artwork or hosted setting was changed. Production Results remain **off**.

## Public behavior

| Server state | Homepage behavior |
| --- | --- |
| Off before confirmed exam completion | Existing pre-exam/exam-day hero and Hall Ticket UI. A neutral Results navigation link opens the closed portal. |
| Off with exam date passed but no confirmed end | Neutral examination updates. The date passing does not claim completion or announce Results Coming Soon. |
| Off after a configured, confirmed exam end | **Results Coming Soon**. No declaration date is shown. |
| Valid provisional publication | Red primary **Check Result** in navbar, hero and footer; all point to `/results`. |
| Valid final publication | Red primary **Check Result** in the same places. |
| Enabled publication with invalid runtime settings or a foreign host | **Results temporarily unavailable**. No active result CTA; API/page remain closed. |
| Publication withdrawn by setting off | Published CTAs disappear. Confirmed-completion pages return to the closed/coming-soon message. |

Answer Keys and Hall Ticket retain their independent controls. A published Result never enables either service or changes their underlying views. They remain secondary actions when Results is primary; on mobile the navbar keeps the main Result action visible and the remaining service links in the accessible menu.

The existing pre-exam headline and fixed hero artwork are retained. Publication is an explicit office decision, so a deliberately enabled publication can be shown even if an exam end has not been configured. There is no inferred completion time, automatic declaration date or scheduled Result activation.

Legacy `MAHAVIRAA_EXAM_LIFECYCLE_CONFIG.results` dates, resource URLs and `enabled` flags no longer authorize result publication or create external result CTAs. Every result CTA routes to `/results`. Spreadsheet values and asset replacement cannot change publication.

See [permanent production configuration](results-production.md) for the current one-time release process. The final data contract stays enabled through all artwork stages.

## Existing controls

- Vercel stays final after the one-time deployment. Signed, cached Results metadata determines remote off/final availability. Local off remains an emergency override. Invalid configuration, remote errors or mismatched states fail closed.
- `MAHAVIRAA_EXAM_LIFECYCLE_CONFIG.examEndsAt` is used only if already confirmed and configured. This phase sets no end time. A real end-time configuration remains an office decision.
- Answer Key, Hall Ticket and preparation settings retain their existing behavior.
- Approved artwork checks and the independent Apps Script gate described in [Phase 07D](phase-07d-result-artwork.md) remain in force. The homepage makes no upstream spreadsheet or artwork requests to decide publication.

The shared refresh revision now includes public result state and stage. Published, coming-soon and unavailable pages check at most every 30 seconds while visible; existing earlier examination/resource boundaries still take precedence. Returning to a visible page also checks the revision. The `/results` page reuses this refresh, so withdrawal removes an open form/result/PNG rather than leaving an active portal until reload. Server authorization closes immediately on subsequent requests. A temporary request failure is retried without changing publication on the client.

For withdrawal, set the standalone Results Script Property to off. The homepage and open portal refresh from the remote state using the cache/polling bounds in the production guide. Vercel stays final. Previously downloaded PNG files remain snapshots.

## Fictional verification

```powershell
npm test
npx --no-install tsc --noEmit
npm run build
node tests/results-mobile.mjs homepage
node tests/results-mobile.mjs
```

The homepage browser mode uses a loopback-only development server, temporary fixture keys and an explicit test-process clock/environment preload. Its ignored fixture file switches server state; there is no application route or client query parameter that enables publication. Real `MAHAVIRAA_RESULTS_PUBLICATION` remains off throughout. All end times in the preload are fictional and never written to `.env.local`, production configuration, Apps Script or the spreadsheet.

Scenarios cover pre-exam, exam day, date passed without completion, confirmed completion, provisional, final, unavailable, withdrawn, Results with the other services off, and explicit publication before an end time is known. Chrome checks run at 320/390/430/1024/1440px, validate `/results` destinations and red CTA priority, check independent services and 44px targets, and exercise mobile menu Escape/focus behavior. Live transitions verify withdrawal on both an already-open homepage and an authorized selected-result view.

Screenshots and check reports are in ignored `artifacts/results-homepage/`. Existing portal, rendering and Hall Ticket regression checks continue using fictional records.
