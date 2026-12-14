# Phase 05A — Mahaviraa website audit and release preparation

Audited on 14 December 2026, six days before the confirmed Mahaviraa Scholarship Exam on Sunday, 20 December 2026. The website serves two tasks, Hall Ticket and Official Answer Keys. The approved navbar, artwork, hero, eligibility strip and Hall Ticket flow remain the design baseline. The project is in its genuine pre-exam state with Hall Ticket live access, answer keys and clarification closed.

## Executive summary

The audit reproduced a student-name URL leak before JavaScript was operational, a narrow-screen text-resizing failure and missing preview indexing controls. The fixes protect the input, restore reflow, add controlled search and sharing metadata, and tighten HTTP response headers. The footer now uses the same institutional palette and telephone destinations as Hall Ticket and links to the two services. The approved artwork remains the hero master.

The exact, registry-recommended Next.js 16.5.1 version passed the isolated build and full re-audit with **zero known vulnerabilities reported**. The updated lockfile changes the Next.js dependency family and its required packages. React, React DOM and TypeScript retain their existing pins and resolved versions. The existing workspace development session was left running on its previous installation. A fresh `npm ci` uses the audited lockfile for the next installation.

The bottom line for student data is unchanged. The deployment still needs an approved identity and record-access policy, verified ingress identity and a shared durable store before it can serve live lookups. The office must approve each separate resource release. See the [office activation and rollback checklist](office-activation-checklist.md).

## Baseline and scope

- Verified `D:\nyalkaran\mahaviraa-scholarship-bharuch` and the read-only `D:\nyalkaran\Genius 360\genius-360-bharuch` reference. `git status` reported no repository metadata in the active directory, so existing changes could not be classified against a Git baseline. Auditing used an isolated source and dependency copy and preserved the active workspace and its running development service.
- Read the existing Phase 03 and 04 setup and implementation documents. The installed baseline was Next.js 16.4.0, React and React DOM 19.3.0, and TypeScript 5.9.3, using Node 26.13.1 for the audit. There were no local production environment files or MAHAVIRAA settings present. The baseline build and all 58 tests passed independently.
- Examined the homepage, `app/api/hall-ticket`, the PDF route, the exam-state refresh route, publication configuration, Apps Script source and offline fixtures. No official services, student records or production data were used. Browser tests isolated fictional resources and blocked external document destinations.

## Prioritised issue register

| Severity | Affected area and evidence | Action and expected impact | Verification |
| --- | --- | --- | --- |
| Critical | The public npm advisory audit flagged the pinned Next.js 16.4.0 package. The package had ten advisories in the registry response, including two critical entries. | Updated to the registry-recommended exact 16.5.1 version and audited the generated lockfile. | Zero known vulnerabilities in the full patched audit, clean build and browser regression. |
| Critical | `hall-ticket-runtime.ts` has no production store, trusted ingress binding or record entitlements. Local tests use a simulated store and fictional policy. | Keep the portal closed until all three bindings, the trusted record identity and external services are approved and proven together. | Production-style mock and incomplete-live denial tests. Cross-instance authorized real preflight remains blocked. |
| High | With scripts disabled, the synthetic search form made a native GET request containing the student name. The local server request log and address bar both showed the fictional input. A live form would use the same markup. | Remove the native successful name control and provide no-script instructions. The React flow retains the input and submits the authorized same-origin JSON request. | Repeat the native submission, inspect the resulting URL and verify the full fictional workflow. |
| Medium | At 320px with 150% default text, the baseline page widened to 386px and clipped the Menu control. Sticky offsets used only the nominal header height. | Allow the brand and compact facts to reflow, wrap eligibility items, and derive anchor offsets from the actual header height. Keep short menus scrollable. | 320px larger-text fixture, keyboard navigation and sticky offset checks. |
| Medium | Baseline HTML had no robots directives, canonical or social tags. Robots and sitemap returned HTTP 404. Preview instances could present publicly indexable pages. | Make indexing an exact production-host opt-in. Provide safe default metadata, a single public sitemap entry on the approved host and a social asset. | Unapproved and approved synthetic Host requests, preview sitemap, API crawler directives and unit tests. |
| Medium | The baseline root response exposed the framework banner and had no frame, MIME-sniffing or referrer controls. Existing API privacy headers applied only to the sensitive replies. | Set consistent framing, base URL, form destination and content-type protections. Apply `no-referrer` and `noindex` to API routes. | Compare actual home and API headers and run the browser regressions with the policy in effect. |
| Low | The closed Hall Ticket state used the interactive client module. The footer lacked links to the two key services and duplicated phone destinations. | Render the closed panel on the server. Load the workflow only when its service is available. Share the approved contact details and add compact service links. | Compare transfer size, unchanged service panels, phone and directions destinations, and footer screenshots. |
| High | No approved live Google, Cloudflare, Drive or hosting infrastructure was available. The Apps Script stores up to 128 current nonces in a locked script property and reads the configured range per call. | Verify ownership, quotas, peak workload, replay capacity and sharing during authorized preflight. Keep all release controls closed pending approval. | Synthetic coverage only. Hosting checks and authorized workload tests are outstanding. |

The package findings are reported at the dependency level. No exploit was attempted and there was no evidence of an incident. [Next.js support policy](https://nextjs.org/support-policy) · [npm advisory reference](https://github.com/advisories/GHSA-2464-fhr4-w9xw) · [npm advisory reference](https://github.com/advisories/GHSA-673q-mjm6-r5xr)

## Design, usability and accessibility

The approved headline, eligibility marks, CTA hierarchy and gold-on-ivory artwork were retained. The services grid keeps the approved proportion that gives the interactive Hall Ticket flow room on desktop and stacks on narrow screens. In the closed state, the shorter Hall Ticket notice leaves more space beneath that side of the grid. The balance changes normally as the flow opens, so equal-height decorations were unnecessary. At narrow widths, 40px and 44px header and action targets stay distinct, and the enlarged-text layout deliberately wraps rather than hiding information.

The footer was the intentional visible refinement. A Segoe UI hierarchy and the existing navy, royal blue and gold distinguish the verified address, directions and exam-office telephone links. The compact secondary row links to Hall Ticket and Answer Keys. Contacts use `+91` dialing values with the confirmed display numbers `99130 06732` and `99985 72797`. The address matches the office brief, and the destination matches the reference project's Google Maps pin. Directions opens a new tab and has an explicit accessible name.

The audit assessed landmarks and heading levels, label associations, error and status announcements, tab order, visible focus, sticky offsets, target size, reduction of motion, form input, visual reflow, and the information available when scripts are disabled. The hero illustration remains decorative because the surrounding DOM contains the examination name, date and actions. Automated axe results cover the specified local views. WCAG conformance, device keyboard behavior and the actual third-party challenge require manual checks beyond those results. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Security and privacy

- Apps Script accepts a bounded HMAC-signed request scoped to the configured dataset. It validates version, time, nonce and operation before accessing a read-only Sheets range. A script lock protects the shared nonce ledger, and a full or malformed ledger fails closed. Cross-instance protection depends on the final deployment sharing that ledger and its signing scope. Real quota and lock contention still need an approved synthetic load check.
- The Hall Ticket API validates origin, JSON type and body size. It checks Turnstile hostname, action and age on the server, claims the challenge atomically, and issues an expiring, scope-bound `__Host-` cookie with Secure, HttpOnly and SameSite Strict. The durable store contract requires atomic `get`/state comparison, rate consumption, challenge claim and retention expiry. Turnstile verification alone confers no record entitlement. [Cloudflare Siteverify documentation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- Search, record selection and document delivery recheck their own authorization. The API limits result breadth, filters by entitlement and gives a visitor opaque selection references. A PDF request rechecks the active selection, expiry and download policy, both release flags and the final Drive destination. The portal uses `private, no-store` and `no-referrer`. Mock proofs and fictional rows are restricted to explicitly enabled development mode. No approved multi-instance infrastructure was verified.
- Responses contain only needed registration fields. Guardian names, home addresses, private phone numbers, sheet rows, secrets and internal diagnostics are outside the public contract. The contact numbers in the footer are the office's approved public numbers. The only native form privacy defect verified was the fictional name in the GET query, corrected in the form markup. Synthetic open-session details stay in memory. Do not log request bodies or signed envelopes at the host, and verify provider access logs and retention before the official launch.
- The Answer Keys server view excludes unpublished and embargoed destinations from HTML, RSC and browser assets. Its refresh endpoint carries only a public revision and check delay. Site-wide response headers limit embedding, form actions and MIME sniffing, and the API paths are excluded from search. These headers can coexist with the approved Turnstile frame once its integration is activated. Live CSP and proxy behavior still need final host verification. [Next.js response headers](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers)
- After a permitted response discloses a Google link, the website cannot revoke an already-shared Drive URL, an open Google Form or a downloaded document. The office must enforce the file and responder permissions at Google. A deliberately public Answer Keys folder can reveal any accessible material placed in it. [Google Drive sharing permissions](https://developers.google.com/workspace/drive/api/guides/manage-sharing)

## Search and social metadata

The confirmed page title includes the academic year, institution and Bharuch. The description identifies exam information, hall tickets and answer-key updates. The existing favicon contains three icon sizes. The 1200 × 630 social image uses the approved transparent artwork on ivory. Before the approved origin and explicit indexing setting are active on the serving host, the page returns `noindex, nofollow` and no canonical or sitemap entry. `robots.txt` allows crawlers to read the homepage directive and disallows API paths. When the approved host is active, the sitemap exposes only `/` and the Open Graph image uses that fixed origin. The application does not derive a canonical or asset URL from an unapproved request host. Access controls for private previews belong at the host. [Next.js Open Graph metadata](https://nextjs.org/docs/app/getting-started/metadata-and-og-images) · [Google guidance for noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)

## Performance before and after

The figures below are medians from three cold-browser-cache visits for each condition in headless Chrome over loopback. Desktop used 1440 × 900 at DPR 1, 20ms latency and 1.2MB/s. Mobile used 390 × 780 at DPR 2, 80ms latency, 200KB/s and 4× CPU slowdown. Chrome DevTools Protocol supplied transfer sizes and the Performance API supplied paint, event and long-task timings. The median desktop and mobile values include repeat visits after the local image optimizer was warm. The blocking-time figure sums work above 50ms in long tasks from first contentful paint through load plus an 850ms observation window. Event durations use Chrome's 16ms observer threshold. These are lab measurements. Lighthouse and real-user metrics were unavailable. [Per-run measurements](../artifacts/phase-05a/performance.json)

| Metric | Desktop before | Desktop after | Mobile before | Mobile after |
| --- | ---: | ---: | ---: | ---: |
| First Contentful Paint | 164ms | 168ms | 400ms | 424ms |
| Largest Contentful Paint | 400ms | 404ms | 1,612ms | 1,620ms |
| Cumulative Layout Shift | 0 | 0 | 0 | 0 |
| Observed load blocking time | 0ms | 0ms | 0ms | 0ms |
| Sampled click duration, median longest reported event | 24ms | 16ms | 16ms | 16ms |
| Initial transferred bytes | 270,122 | 270,135 | 272,431 | 272,445 |
| JavaScript bytes | 151,750 | 151,389 | 151,750 | 151,389 |
| Image bytes | 101,513 | 101,725 | 103,823 | 104,035 |
| Font bytes | 0 | 0 | 0 | 0 |
| Initial requests | 12 | 13 | 12 | 13 |

The LCP element was the hero artwork. The closed Hall Ticket is server-rendered, while the workflow loads from a separate chunk when the service is available. Across the upgraded framework and app changes the median transfer was essentially flat, with 361 fewer script bytes and one additional initial request. The timing changes are small relative to run-to-run variability. The page keeps a prioritized hero image, uses system fonts, avoids third-party requests in the default state and checks lifecycle state only at boundaries or its five-minute visible interval.

Sharp confirmed a 2400 × 1500 sRGB PNG master with four channels and alpha values from 0 to 255. It is 3,782,753 bytes and its SHA-256 remained `6f74992cf8f6ed979933729beb60876f65ae0d23a8f079fe492eb2072638bc69`. A lossless WebP export reduced the master to 2,923,518 bytes. At 750px a lossless WebP measured 383,588 bytes, while the existing Next Image path already sent roughly 100KB of WebP over the wire. A separate hero derivative would duplicate the existing optimized delivery. The unchanged source, delivered transparency and rendered hero were reviewed against the baseline. The 117,915-byte JPEG is an independent social asset.

## Actual verification

- The patched Next.js 16.5.1 production build and standalone TypeScript check passed. All 60 tests passed, including the 58 baseline tests and two indexing and canonical boundary tests. Scoped lint passed on 61 files across the app, components, server code and local fixtures.
- Chrome checked all 16 requested widths from 320 to 1920px, three short or landscape viewports, three CSS-layout equivalents of 125%, 150% and 200% browser zoom and 150% default text at 320px. The baseline had 66px overflow at the larger font. The final page had no measured overflow or clipped controls. A separate long-title test confirmed reflow, sticky offsets and visible keyboard navigation in Chrome 158 and Edge 159. Native zoom UI and physical mobile keyboard behavior were outside this headless test. Firefox and WebKit were unavailable.
- The lifecycle sweep passed 180 checks across nine configurations and 12 SSR-to-hydrated DOM and geometry comparisons. It covered phase-specific CTA priority, desktop and mobile navigation, legacy `#answer-key`, reduced motion, all configured calendar boundaries and the no-store refresh endpoint. The unavailable catalogue fixture separately verified withheld invalid destinations in HTML and RSC. The open-tab checks crossed midnight IST, synthetic publication, clarification opening and closure without document reloads.
- Twelve scoped Chrome axe scans across closed, fictional form and publication states reported zero violations on the tested WCAG rules. No unexpected browser warnings or hydration errors appeared. A local-only simulated Turnstile fixture at 320px exercised load failure, retry, expiry, widget replacement, keyboard input, denied PDF access and recovery. It used long fictional registration and centre text and verified wrapping. The selected fictional name, seat and centre were absent from browser storage and script-readable cookies. The fixture route returned 404 in the production build. The actual Cloudflare widget and assistive-technology combinations remain part of the authorized preflight.
- The fictional Hall Ticket workflow passed at 390px and 1440px, including transport failure, expiry and aborted request. The approved navbar, hero and eligibility strip and the Hall Ticket form, verification, selection and preview regions were pixel-identical at both widths. Desktop comparisons cropped the Hall Ticket panel to exclude the adjacent catalogue. The browser native form probe no longer placed the fictional name in URL or request logs.
- Eight production POST requests across mock-configured and incomplete-live instances returned HTTP 503, no session cookie and the expected no-store/robots headers. The approved-host and preview metadata behaved independently. No fixture IDs, unpublished links or secret configuration names were found in production browser assets. A JavaScript-disabled view retained the examination and service notices. The server-rendered footer had the two confirmed telephone targets and Maps URL, and both the favicon and social image were served.

### Screenshot comparisons

| CSS width | Before | Final full page | Final services and support |
| --- | --- | --- | --- |
| 1920 | [Desktop baseline](../artifacts/phase-05a/before-1920.png) | [1920](../artifacts/phase-05a/full-1920.png) | [1920 services](../artifacts/phase-05a/services-footer-1920.png) |
| 1440 | [Desktop baseline](../artifacts/phase-05a/before-1440.png) | [1440](../artifacts/phase-05a/full-1440.png) | [1440 services](../artifacts/phase-05a/services-footer-1440.png) |
| 1280 |  | [1280](../artifacts/phase-05a/full-1280.png) | [1280 services](../artifacts/phase-05a/services-footer-1280.png) |
| 1024 |  | [1024](../artifacts/phase-05a/full-1024.png) | [1024 services](../artifacts/phase-05a/services-footer-1024.png) |
| 768 | [Tablet baseline](../artifacts/phase-05a/before-768.png) | [768](../artifacts/phase-05a/full-768.png) | [768 services](../artifacts/phase-05a/services-footer-768.png) |
| 430 |  | [430](../artifacts/phase-05a/full-430.png) | [430 services](../artifacts/phase-05a/services-footer-430.png) |
| 390 | [Mobile baseline](../artifacts/phase-05a/before-390.png) | [390](../artifacts/phase-05a/full-390.png) | [390 services](../artifacts/phase-05a/services-footer-390.png) |
| 320 | [Compact baseline](../artifacts/phase-05a/before-320.png) | [320](../artifacts/phase-05a/full-320.png) | [320 services](../artifacts/phase-05a/services-footer-320.png) |

- Fictional Hall Ticket [registration](../artifacts/phase-05a/mock-registration-390.png), [verification](../artifacts/phase-05a/mock-verification-390.png), [matches](../artifacts/phase-05a/mock-matches-390.png), [mobile preview](../artifacts/phase-05a/mock-preview-390.png) and [desktop preview](../artifacts/phase-05a/mock-preview-1440.png).
- Synthetic lifecycle [exam day](../artifacts/phase-05a/exam-day-390.png), [published resources and open clarification](../artifacts/phase-05a/published-resources-820.png) and [partial publication](../artifacts/phase-05a/partial-resources-390.png).

## Configuration inventory

| Setting | Status | Release evidence or dependency |
| --- | --- | --- |
| Official spreadsheet ID and tab | Missing | Office-owned private sheet and exact tab name still required. |
| Official mappings | Awaiting office approval | Synthetic maps verified. Confirm headings, source class meaning, mediums, streams, leading-zero seats and venue/document columns. |
| Apps Script deployment URL | Missing | Offline read-only code and health command prepared. Deploy and verify only in the authorized preflight. |
| HMAC signing secret | Missing | Dedicated 64-character hex secret contract verified offline. Set separately in each authorized script and corresponding server. |
| Session signing secret | Missing | Signing, expiry and cookie attributes verified offline. Install a separate scoped secret in the authorized runtime. |
| Turnstile public and private keys | Missing | Widget and Siteverify contract prepared. Use the separate Mahaviraa keys for the approved hostname. |
| Approved hostname and `MAHAVIRAA_HALL_TICKET_ORIGIN` | Awaiting office approval | Exact canonical HTTPS origin and authenticated ingress still required. |
| Shared state, rate limiting and challenge replay | Prepared | TTL, compare-and-set, consume, claim and trusted-source interfaces exist. Install and verify one durable multi-instance service. |
| Apps Script replay protection | Verified offline | Lock and 128-entry ledger passed synthetic tests. Verify quotas and concurrency on the authorized deployment. |
| Visitor identity and record-access policy | Awaiting office approval | Policy and enforcement points exist. An approved rule and production implementation are required. |
| Hall Ticket and official PDF release | Configured closed | Verification, search, ticket and PDF fail closed in production without bindings. Turn on only after authorized approvals. |
| Official PDF permissions and file checks | Awaiting office approval | A matching destination format does not verify contents, sharing or student ownership. |
| Answer Keys and publication schedule | Configured closed | Final resource list, URLs, permissions, timing and catalogue and item approval remain outstanding. |
| Clarification form and window | Configured closed | Official responder URL, form privacy and release approval remain outstanding. |
| Exam date and timezone | Verified | 20 December 2026, Asia/Kolkata. Exact exam-day boundary tested. |
| Exam start, end and any Hall Ticket withdrawal schedule | Awaiting office approval | End time is intentionally unset and withdrawal remains independently controlled. |
| Result date and approved public resource | Awaiting office approval | Separate information and release flags are prepared. |
| Public landing domain and indexing flag | Prepared | No official domain was supplied. Host-specific guard verified with a synthetic hostname. Indexing ships off. |

## GO / NO-GO

| Service or activity | Decision | Next check |
| --- | --- | --- |
| Offline engineering | GO for the final local release candidate | Repeat the runtime gate checks in the approved hosting environment. |
| Public informational page | GO for an authorized staging review with all release flags closed. NO-GO for a live launch today. | Confirm approved domain, HTTPS, proxy rules and office sign-off. Deploy the locked and audited build only. |
| Authorized synthetic preflight | GO to prepare the isolated synthetic account and private health connection when authorized. NO-GO for an end-to-end student portal preflight until the bindings exist. | Implement approved viewer entitlements, verified ingress identity and a shared atomic store. Verify the authorized synthetic PDF. |
| Live Hall Ticket and PDF | NO-GO | Approve and verify the end-to-end access policy, shared state, Turnstile, signed Sheets integration, document permissions, quotas and both PDF release switches. |
| Official Answer Keys | NO-GO | Approve category list, document access and publication or embargo, then verify the exact links in a signed-out session. |
| Official clarification | NO-GO | Approve the official form, response settings, publication control and any confirmed deadline. |

Next implementation step is an **authorized, access-restricted synthetic preflight** with the approved identity policy and durable store. Keep live student access and official PDF delivery closed while that environment is verified.

## Modified files

- `components/HallTicket.tsx`, `components/hall-ticket/HallTicketFlow.tsx`, `components/hall-ticket/HallTicketWorkspace.tsx` and `components/hall-ticket/StudentSearchForm.tsx` isolate the interactive workflow and close the native form privacy gap.
- `components/SiteHeader.tsx`, `app/landing.module.css` and `app/globals.css` correct narrow-screen wrapping and sticky offset. `components/SiteFooter.tsx`, `components/site-footer.module.css`, `lib/site-contact.ts` and `app/page.tsx` integrate support and navigation.
- `app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, `lib/server/site-indexing.mjs`, `lib/server/site-indexing.d.mts`, `lib/server/site-metadata.ts`, `.env.example` and `public/mahaviraa-social.jpg` prepare approved-host metadata and social previews.
- `next.config.ts` adds response security headers. `tests/site-indexing.test.mjs` adds indexing boundary coverage.
- `package.json` and `package-lock.json` pin the verified Next.js 16.5.1 security update and its required dependencies.
- `docs/phase-05a-final-audit.md`, `docs/office-activation-checklist.md` and `artifacts/phase-05a` record the audit and release preparation.
