# Phase 05A.1 — Preparation Kit and Hall Tickets Coming Soon

The public homepage now gives students the office-approved Preparation Kit while Hall Ticket displays Coming Soon. The announced exam date is Sunday, 20 December 2026. Official hall tickets, answer keys and clarification remain closed in the current configuration.

## Public experience

- The desktop navbar makes Preparation Kit the primary action and gives Hall Ticket, Answer Keys and Contact their own links. At tablet widths the kit stays visible beside the menu. On compact screens it is the first action in the menu and the primary hero action.
- The hero retains the approved headline, original transparent artwork, scholarship amount, exam date and eligibility. A navy preparation action with a gold book icon sits beside the smaller Hall Ticket status link. The second design pass shortened the copy at 320px, refined the Hall Ticket link affordance and aligned the mobile menu action with the navigation list.
- `#hall-ticket` shows the release notice, a contextual kit link and the confirmed support numbers. The student form is absent in this state. The existing fictional flow is still available with explicit local mock mode. An approved live portal restores the workflow when the website PDF release switch is enabled. Record authorization, verification, rate limits and both PDF release gates still apply when students use the API.
- `#answer-keys` and the legacy `#answer-key` remain available. Post-exam publication promotes Answer Keys and keeps the preparation resource independently accessible.

## Configuration and withdrawal

`lib/server/preparation-kit.mjs` owns the approved URL and title. An empty `MAHAVIRAA_PREPARATION_KIT_CONFIG` uses that configuration. Optional JSON fields are `enabled`, `title`, `url` and `withdrawAt`. The destination uses the shared HTTPS Google Drive folder validator. Disabled, malformed, expired or invalid configurations have no public link.

To withdraw immediately, set the environment value to `{"enabled":false}` and apply it to each production instance. To schedule withdrawal, supply the approved `withdrawAt` timestamp with an explicit timezone offset. A fresh request reflects the new state immediately once the environment change is active. The existing server state endpoint also refreshes open pages near a scheduled withdrawal or when the next state check detects a manual change. Withdrawal removes access from the website. Previously shared Google links remain controlled by Drive permissions.

The approved folder opened in an unauthenticated HTTP check on the exact office URL and returned a Google Drive folder view with HTTP 200. The response did not redirect to sign-in or show an access request. No file contents were inspected, and the folder's permissions were left with the office.

## Hall Ticket and CTA policy

| Configuration | Primary homepage action | Other access |
| --- | --- | --- |
| Kit available and Hall Ticket closed | Get Preparation Kit | Hall Ticket Coming Soon links to `#hall-ticket`. Answer Keys remains in navigation. |
| Pre-exam Hall Ticket available | Download Hall Ticket in red | The available kit is secondary. |
| Post-exam answer keys published, including partial publication | Answer Keys | The kit and approved Hall Ticket remain independently accessible. |
| Kit withdrawn or invalid, with Hall Ticket closed and keys unpublished | No primary download action | Hall Ticket and Answer Keys lead to their status sections. |

The office will reuse **Web Hall Ticket Samarthya** and populate the proposed `Mahaviraa Hall Ticket` tab later. Configure the independent Mahaviraa Apps Script for that exact tab. Tabs share file-level permissions and are not independent permission boundaries. Final column headings, data mapping, record authorization, durable limits, the approved account and official PDF permissions remain pending. Keep the synthetic preflight separate. [Office activation checklist](office-activation-checklist.md)

## Verification

- Next.js 16.5.1 production build, standalone TypeScript checks, scoped lint and all 66 automated tests passed. The existing development installation was 16.4.0. It was synchronized from the existing 16.5.1 lockfile and the Mahaviraa development server was restarted on `127.0.0.1:3000`. The lockfile stayed unchanged.
- Chrome verified all requested widths from 320 to 1920px and the 941px navigation breakpoint. The 23 probes included short-height views, CSS-layout equivalents of 125%, 150% and 200% zoom and larger default text at 320px. The primary action remained reachable and the layout did not overflow.
- Four axe scans passed. Keyboard menu navigation, visible focus, Hall Ticket scroll placement and the legacy Answer Keys anchor worked. The server-rendered and hydrated public content matched and the browser reported no unexpected console messages.
- The approved URL and secure new-tab attributes matched in both navbar presentations, the hero and the Coming Soon section. The invalid and disabled configurations withheld destinations from HTML, RSC and browser assets. A scheduled withdrawal updated an already-open preview without a full reload.
- The existing Hall Ticket mock workflow passed at 1440px and 390px. The released Hall Ticket interface fixture and published Answer Keys fixture exercised the CTA hierarchy with fictional data at both widths. Mock-configured and incomplete-live production processes returned HTTP 503 for verification, search, selection and PDF across eight checks. The test-only UI route was absent from the production build.
- The hero PNG still matched its baseline SHA-256. Hall Ticket, official Answer Keys and clarification remained closed in the genuine configuration. All verification used local or fictional registration data.

## Screenshots

| View | Before | Final |
| --- | --- | --- |
| Desktop, 1440px | [Navbar and hero](../artifacts/phase-05a1/before-1440.png) | [Navbar and hero](../artifacts/phase-05a1/hero-1440.png) · [Full page](../artifacts/phase-05a1/full-1440.png) |
| Tablet, 768px | [Navbar and hero](../artifacts/phase-05a1/before-768.png) | [Navbar and hero](../artifacts/phase-05a1/hero-768.png) |
| Mobile, 390px | [Navbar and hero](../artifacts/phase-05a1/before-390.png) | [Navbar and hero](../artifacts/phase-05a1/hero-390.png) · [Full page](../artifacts/phase-05a1/full-390.png) · [Open menu](../artifacts/phase-05a1/mobile-menu-390.png) |
| Compact mobile, 320px | | [Navbar and hero](../artifacts/phase-05a1/hero-320.png) |

- Hall Tickets Coming Soon on [desktop](../artifacts/phase-05a1/hall-coming-soon-1440.png) and [mobile](../artifacts/phase-05a1/hall-coming-soon-390.png).
- Fictional Hall Ticket [registration](../artifacts/phase-05a1/mock-registration-390.png), [mobile preview](../artifacts/phase-05a1/mock-preview-390.png) and [desktop preview](../artifacts/phase-05a1/mock-preview-1440.png).
- Synthetic [released Hall Ticket](../artifacts/phase-05a1/synthetic-released-1440.png) and [published Answer Keys](../artifacts/phase-05a1/synthetic-published-1440.png).

## Modified files

- `app/page.tsx`, `app/landing.module.css`, `components/SiteHeader.tsx`, `components/ScholarshipHero.tsx` and `components/PreparationKitLink.tsx` render the new hierarchy and accessible Drive actions.
- `components/hall-ticket/HallTicketWorkspace.tsx` and `components/hall-ticket/hall-ticket.module.css` render the public notice and preserve the existing enabled form.
- `.env.example`, `lib/exam-lifecycle.mjs`, `lib/exam-lifecycle.d.mts`, `lib/server/exam-experience.mjs`, `lib/server/exam-experience.d.mts`, `lib/server/exam-runtime.ts`, `lib/server/preparation-kit.mjs` and `lib/server/preparation-kit.d.mts` implement the independent server gate and shared CTA policy.
- `tests/preparation-kit.test.mjs` adds six tests. `tests/exam-lifecycle.test.mjs` retains its existing test with the pre-exam unavailable expectation updated to the office's new instruction.
- `docs/office-activation-checklist.md`, `docs/phase-03b-production-setup.md`, this report and the Phase 05A.1 screenshot gallery record the changes.
