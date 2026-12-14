# Phase 04B — Examination lifecycle

The Mahaviraa Scholarship Exam 2027–28 takes place on Sunday, 20 December 2026. The website uses `Asia/Kolkata` for display and an explicit `+05:30` offset for the exam-day boundary. The shipped configuration has no scheduled completion, answer-key release, clarification opening or result announcement.

## State transitions

| State | Trigger | Website experience |
| --- | --- | --- |
| `PRE_EXAM` | Before `2026-12-20T00:00:00+05:30` | The approved hero and navigation, with Download Hall Ticket as the default primary action. |
| `EXAM_DAY` | From that boundary until a confirmed end time or the end of the IST calendar day | Exam-day greeting. Hall Ticket and publication limits continue to apply independently. |
| `EXAM_DATE_PASSED` | The exam date has passed and a confirmed end time has yet to take effect or was never supplied | Neutral examination updates with no claim of completion. |
| `EXAM_COMPLETED` | At or after a valid confirmed exam end time | Completion message, published resources when available, and concise result information. |

The server resolves the lifecycle, resource catalogue, clarification and results from one time sample per request. The navbar, hero and Answer Keys section use that same decision. Answer Keys becomes the primary action only when the catalogue has at least one valid, approved public resource. If Hall Ticket is available, it stays linked when Answer Keys becomes primary. After the exam date or confirmed completion, a closed Hall Ticket remains reachable by `#hall-ticket` without a Download Hall Ticket CTA. `#answer-keys` and legacy `#answer-key` both remain valid.

Hall Ticket operates under its own verification, record access and PDF release policy. For office procedures see [Phase 03B](phase-03b-production-setup.md) and [Phase 03C](phase-03c-verification-setup.md).

## Configuration

Keep `MAHAVIRAA_EXAM_LIFECYCLE_CONFIG` and `MAHAVIRAA_ANSWER_KEYS_CONFIG` in the **server** runtime environment. Both are empty by default. An empty lifecycle configuration is equivalent to `{}`. The exam date is already confirmed in code. Omit every optional field until the office confirms it.

| Field in `MAHAVIRAA_EXAM_LIFECYCLE_CONFIG` | Effect |
| --- | --- |
| `examStartsAt` | Optional. Used to validate the end time. The exam-day greeting always takes effect at midnight IST. |
| `examEndsAt` | Confirms when the site may say the examination has concluded. |
| `answerKeysPublishAt` | Adds a time embargo to the existing catalogue and item approvals. It opens at the configured instant. |
| `clarificationOpensAt` | Opens the independent clarification window at the configured instant, subject to the form approval and URL checks. |
| `clarificationClosesAt` | Withdraws the form link at the configured instant. May be supplied independently from an opening time. |
| `results.date` | Confirmed local calendar date as `YYYY-MM-DD`, displayed after the exam day or confirmed completion. Informational only. |
| `results.enabled` | Explicit JSON boolean approval to display the results resource. |
| `results.resource` | Office-approved `{ "kind": "drive-folder" or "pdf", "url": "…" }`. Accepts the same Google Drive URL formats as answer keys. |

All boundary timestamps need an explicit UTC offset or `Z`. The office can enter IST using `YYYY-MM-DDTHH:mm:ss+05:30`. Invalid calendar dates and timezone-free timestamps are rejected. An optional start must fall on the IST exam date and precede any confirmed end. A scheduled key release or clarification opening must be at or after the confirmed exam end when supplied, or at or after exam-day activation otherwise. Clarification closure must follow its opening or the earliest applicable release boundary. A result date cannot precede the exam or, where configured, the IST completion date. Invalid timing for one service withholds that service's scheduled release. An unreadable lifecycle JSON object blocks approved resource releases whose timing cannot be established. Missing timing retains manual release.

The example below keeps production with its confirmed date and every release disabled. Resource fields and formats are documented in [Phase 04A](phase-04a-answer-keys.md).

```dotenv
MAHAVIRAA_EXAM_LIFECYCLE_CONFIG={}
MAHAVIRAA_ANSWER_KEYS_CONFIG={"catalogue":{"enabled":false,"resources":[]},"clarification":{"enabled":false}}
```

For an approved future announcement, add `results.date`. That date can pass while the site continues to show the scheduled date. A result link requires `results.enabled: true` and an approved URL. Result access is a public resource link. Phase 04B includes no student-result lookup.

### Office activation and withdrawal

1. Confirm the start and end times, whether keys are manual or scheduled, the exact publication instant if scheduled, the final folder or PDF organisation, and the official clarification URL and optional window. Verify Drive and Forms permissions in a signed-out browser. Confirm the result date and an approved public destination if applicable.
2. **Manual answer keys.** Omit `answerKeysPublishAt`. Once approval is granted, set `catalogue.enabled: true` and set `published: true` for each approved item with a valid destination. Apply the environment to the running release. The optional per-item `publishedAt` is publication history.
3. **Scheduled answer keys.** Enter the confirmed `answerKeysPublishAt` in the lifecycle configuration. Apply it together with the approved catalogue and items to every serving instance. The time gate and both approval levels must pass. A valid pending item remains withheld even after the catalogue opens. To change a schedule, apply the replacement embargo and approvals together on all instances.
4. **Clarification.** Set `clarification.enabled: true` and the approved responder URL. Add confirmed opening and closing boundaries when relevant. At closure the site withdraws the link. Use Google Forms controls to stop responses from previously shared links.
5. **Emergency withdrawal.** Set the catalogue switch or individual item approval to `false`, turn off clarification or disable results as needed, then restart or update the environment on every serving instance. Verify HTML in a fresh session and ensure any proxy respects `no-store`. Revoke public access at Google Drive or Forms if access itself must end. A previously disclosed URL or downloaded file can outlive its presence on the website.
6. **Hall-ticket withdrawal.** Follow the separate Phase 03C procedure only when the office approves it. The examination end and resource publication have no effect on Hall Ticket controls.

## Rendering and propagation

The home page and `/api/exam-state` render dynamically at request time with no-store responses. The state endpoint returns a revision of the public view and a bounded delay. Raw configuration, scheduled URLs and withheld destinations stay on the server. The lightweight client checks near the next configured boundary, at most five minutes apart while visible, and when returning to a visible or restored tab. A changed revision triggers a Next.js RSC refresh that preserves unaffected client state such as the Hall Ticket form. On a temporary network failure the client retries after 30 seconds. [Next.js dynamic rendering](https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config#dynamic) · [Next.js router refresh](https://nextjs.org/docs/app/api-reference/functions/use-router)

A fresh request reflects the current server decision immediately once the new configuration is active. An open, visible tab generally updates around the scheduled boundary plus a round trip. For manual changes it checks within five minutes during normal connectivity, or sooner when the visitor returns to the tab. The client's timer requests a new server decision. The server alone decides whether links are public. Keep production instance clocks synchronized and runtime configuration consistent across instances.

## Local synthetic previews

After `npm run build`, run the process below and open `http://127.0.0.1:3140`. Fixtures run against the normal production build on loopback, with a test-only process clock, fictional resource destinations and Hall Ticket disabled. The launcher is in `tests/fixtures`. Request headers, cookies and query parameters have no preview or time-override authority. Fixture times and dates are fictional and are separate from office configuration. Use Chrome network blocking for Drive and Forms when verifying link presentation.

```powershell
node tests/fixtures/serve-exam-lifecycle.mjs published 3140
```

Available cases are `pre`, `day`, `date-passed`, `completed`, `published`, `partial`, `closed` and `results`. For an automatic transition, open the page immediately after starting `day-transition` (rolls into exam day after 12 seconds) or `transition` (opens approved keys and clarification after 20 seconds, then closes clarification seven seconds later). The clock advances only inside the isolated test process. Stop the process when done.

## Office checklist and audit readiness

- [ ] Confirm the official start, end and optional resource release times in IST.
- [ ] Confirm final answer-key categories, official destinations, access permissions and approval of each published item.
- [ ] Confirm the clarification form and any approved opening or closing time.
- [ ] Confirm the result date and the URL and approval when the public result resource is ready.
- [ ] Confirm any separate Hall Ticket withdrawal policy. Complete the prior approval and deployment requirements before using live verification, Sheets or official PDF delivery.
- [ ] Verify production runtime time, environment consistency and no-store behavior on the actual hosting infrastructure during the final audit.

## Verification results

- The Next.js 16.4.0 production build, standalone TypeScript validation and scoped ESLint passed. All 58 automated tests passed, including the 45 existing tests and 13 new lifecycle tests.
- Chrome passed 144 layout checks across nine configurations at 320, 360, 375, 390, 430, 540, 768, 820, 1024, 1280, 1440 and 1920px, plus four short or landscape sizes. Desktop, mobile and legacy-anchor navigation cleared the sticky header. Keyboard focus was visible, reduced motion was respected and six automated mobile accessibility scans found zero WCAG 2.1 A/AA violations.
- Twelve SSR-to-hydrated comparisons matched both markup and element geometry. Browser runs reported zero unexpected console warnings or hydration errors.
- HTML and RSC responses exposed only expected approved links. The state endpoint returned only revision and refresh delay with `private, no-store`. Preview query parameters, headers, cookies and unused fixture environment fields had no effect on the standard production process. Production browser assets contained no test markers or private configuration names.
- One open tab advanced to exam day at the IST boundary via one status request and one RSC refresh. A separate open tab updated at synthetic key publication and clarification opening, then removed the clarification link at closure. It used two status requests and two RSC refreshes, retained its anchor and loaded the document only once.
- The real configuration displayed the pre-exam hero, unpublished keys and closed clarification. The approved navbar, hero and eligibility strip and the Hall Ticket registration, verification, selection and preview screenshots matched pixel for pixel at 1440 and 390px. The mock workflow passed at both widths in an isolated development copy. Production returned HTTP 503 for unconfigured verification, search, ticket and PDF requests.
- With fictional Hall Ticket access available and answer keys published, Chrome verified that Answer Keys took priority and Hall Ticket stayed reachable from both desktop and mobile navigation.

The lifecycle is ready for the final website audit. External destinations and hosting behavior can be verified after the office provides official resources and approves deployment.

### Screenshots

- Current pre-exam experience on [desktop](../artifacts/phase-04b/01-pre-exam-desktop.png) and [mobile](../artifacts/phase-04b/02-pre-exam-mobile.png).
- Synthetic exam-day experience on [desktop](../artifacts/phase-04b/03-exam-day-desktop.png) and [mobile](../artifacts/phase-04b/04-exam-day-mobile.png).
- Synthetic [neutral date-passed state on tablet](../artifacts/phase-04b/05-date-passed-tablet.png) and [completed exam awaiting keys on mobile](../artifacts/phase-04b/06-completed-awaiting-mobile.png).
- Synthetic [published hero with a confirmed result date on desktop](../artifacts/phase-04b/07-published-desktop.png), [published keys and open clarification on tablet](../artifacts/phase-04b/08-published-tablet-resources.png), [partial keys on mobile](../artifacts/phase-04b/09-partial-mobile-resources.png), [closed clarification on tablet](../artifacts/phase-04b/10-clarification-closed-tablet.png) and [published results on mobile](../artifacts/phase-04b/11-results-published-mobile.png).

## Modified files

- `lib/exam-lifecycle.mjs` and `lib/exam-lifecycle.d.mts` replace `lib/exam.ts` as the source for the confirmed date, timestamp validation, phase and navigation policy.
- `lib/server/exam-experience.mjs`, `lib/server/exam-experience.d.mts` and `lib/server/exam-runtime.ts` resolve the request-time public view and refresh metadata.
- `lib/server/answer-keys.mjs` and `lib/server/answer-keys.d.mts` apply the optional schedule to the existing release checks and validation.
- `app/page.tsx`, `app/landing.module.css`, `components/ScholarshipHero.tsx`, `components/SiteHeader.tsx`, `components/AnswerKeysIcon.tsx` and `components/answer-keys/AnswerKeysSection.tsx` integrate phase presentation and action priority.
- `app/api/exam-state/route.ts` and `components/ExamStateRefresh.tsx` update open pages from server state.
- `.env.example` adds the empty schedule variable. `tests/exam-lifecycle.test.mjs` and the three exam lifecycle preview files in `tests/fixtures` supply deterministic tests and isolated previews.
- `docs/phase-04b-examination-lifecycle.md` and `artifacts/phase-04b/*.png` document the workflow and screenshots.
