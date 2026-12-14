# Phase 05A.2 — Preparation Kit campaign

The Preparation Kit leads the header, hero and footer while it is the highest-priority available service. All three links open the official Google Drive folder in a new tab from the existing resource configuration. The hero uses a full-width 60px button at standard text size. Hall Ticket Coming Soon uses a pale red action that takes visitors to the status section. The status section retains the exam office contacts and release message.

On phones, the header keeps both actions visible in a dedicated row. The tablet header fits both actions next to the menu in a single row. Short mobile and tablet viewports use a scrolling header to preserve reading space. The footer places the two actions in a centred panel above the office details. The Contact link goes to those details.

The existing release rules determine when Download Hall Ticket or Answer Keys takes priority. The current public view shows the kit, Hall Ticket Coming Soon, unpublished Answer Keys and closed clarification. The approved PNG was verified against its original SHA-256 checksum.

## Before and after

| View | Before | After |
| --- | --- | --- |
| Desktop hero, 1440px | [Before](../artifacts/phase-05a2/before-1440.png) | [After](../artifacts/phase-05a2/hero-1440.png) |
| Desktop full page, 1440px | [Before](../artifacts/phase-05a2/before-full-1440.png) | [After](../artifacts/phase-05a2/full-1440.png) |
| Tablet hero, 768px | [Before](../artifacts/phase-05a2/before-768.png) | [After](../artifacts/phase-05a2/hero-768.png) |
| Phone hero, 390px | [Before](../artifacts/phase-05a2/before-390.png) | [After](../artifacts/phase-05a2/hero-390.png) |
| Phone full page, 390px | [Before](../artifacts/phase-05a2/before-full-390.png) | [After](../artifacts/phase-05a2/full-390.png) |
| Narrow phone hero, 320px | [Before](../artifacts/phase-05a2/before-320.png) | [After](../artifacts/phase-05a2/hero-320.png) |

[Open mobile menu](../artifacts/phase-05a2/mobile-menu-390.png) · [Mobile footer](../artifacts/phase-05a2/footer-390.png) · [Desktop footer](../artifacts/phase-05a2/footer-1440.png) · [Mobile Hall Ticket status](../artifacts/phase-05a2/hall-ticket-390.png) · [Desktop Hall Ticket status](../artifacts/phase-05a2/hall-ticket-1440.png)

The second design pass aligned the mobile card and Hall Ticket action to the page gutters, widened the Hall Ticket target on phones and consolidated the tablet header into one row.

## Verification

- The Next.js production build, `tsc --noEmit`, ESLint across `app`, `components`, `lib` and `tests`, and all 66 existing automated tests passed.
- Four HTTP rendering checks passed for the current pre-exam configuration, a fictional Hall Ticket release, published Answer Keys and kit withdrawal. All three current CTAs used the exact approved URL, `target="_blank"` and `rel="noopener noreferrer"`. The Hall Ticket section contained no kit link. The withdrawn test URL was absent from both HTML and the React Server Component response.
- Chromium passed 24 layout checks spanning 320–1920px, intermediate breakpoints, short and landscape screens, emulated 125%, 150% and 200% zoom layouts and 150% root text at 320px. The browser checks covered overflow, artwork proportions, touch targets, keyboard focus, anchors, sticky offsets and reduced motion.
- Four axe-core scans at 320, 390, 768 and 1440px reported zero violations under the selected WCAG A/AA rules. The JavaScript-disabled Hall Ticket deep link landed below the header. Initial header, main and footer markup matched after hydration, with zero unexpected browser warnings or errors.
- The local fictional Hall Ticket workflow passed at 390 and 1440px, including keyboard navigation, search recovery, selection, reset and deliberate API failure cases. Production mock and incomplete live fixtures rejected all eight tested verification, search, ticket and PDF requests with HTTP 503, private `no-store` cache control and no session cookies.

Browser verification used local Chromium and loopback servers. Live Hall Ticket access remains closed. Deployment was outside this phase.

## Modified files

- Page integration and styles in [app/page.tsx](../app/page.tsx), [app/landing.module.css](../app/landing.module.css) and [app/globals.css](../app/globals.css).
- Shared actions in [CampaignActions.tsx](../components/CampaignActions.tsx), [PreparationKitLink.tsx](../components/PreparationKitLink.tsx) and [campaign-actions.module.css](../components/campaign-actions.module.css).
- Campaign placement in [SiteHeader.tsx](../components/SiteHeader.tsx), [ScholarshipHero.tsx](../components/ScholarshipHero.tsx), [SiteFooter.tsx](../components/SiteFooter.tsx) and [site-footer.module.css](../components/site-footer.module.css).
- Hall Ticket presentation in [HallTicketWorkspace.tsx](../components/hall-ticket/HallTicketWorkspace.tsx) and [hall-ticket.module.css](../components/hall-ticket/hall-ticket.module.css).
- Rendering regression fixture in [check-campaign-rendering.mjs](../tests/fixtures/check-campaign-rendering.mjs), with verification screenshots linked above.
