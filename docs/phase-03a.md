# Phase 03A Hall Ticket

The Phase 03A workflow and screenshots below are historical. For the current two-field workflow and mapping, see the [Phase 03B Hall Ticket guide](phase-03b-production-setup.md).

The Hall Ticket workspace uses the existing `#hall-ticket` anchor. The navbar, hero and eligibility links continue to land there. The Answer Key retains its original content and release state.

## Local demonstration

Run the development server with the mock flag in PowerShell.

```powershell
$env:MAHAVIRAA_HALL_TICKET_MODE = 'mock'
$env:MAHAVIRAA_DEMO = 'true'
npm run dev -- --hostname 127.0.0.1 --port 3001
```

1. At `/#hall-ticket`, enter `Mira` and continue. The academic filters are optional. The stream control appears for admission Std. 11 and clears when the admission standard changes.
2. Run the simulated verification, then choose **Find student registrations**. The demo proof lasts five minutes. An expired proof returns the student to verification with the criteria preserved.
3. Choose a result explicitly. Search returns only the student name and academic details. A group whose displayed details are identical prompts the student to contact the exam office.
4. Open the sample ticket. The preview shows the leading-zero seat number and a demonstration centre. **Download Hall Ticket PDF** is disabled, with the reason shown underneath.
5. **Back to matches** returns to the current results when there is another entry. **Find another student** clears the criteria, proof, results and ticket. Editing the search during a request cancels that request.

[Desktop and mobile workflow screenshots](../artifacts/phase-03a/index.md)

## Fictional exercise data

The demo data includes English and Gujarati medium records across Std. 9, Std. 10 and Std. 11. The fields below belong to the local fixtures.

| Search or filter | Expected demonstration |
| --- | --- |
| `Mira` | Mira Shah in Std. 9 Gujarati and Mira Patel in Std. 10 English |
| `Mira Shah` | Seat `000101`, Demo Centre A and PDF not released |
| `Mira Patel` | Seat `000102`, Demo Centre B and no PDF attached |
| `Aarav Desai`, Std. 11, Gujarati, Science | One selectable result with seat `000103` |
| `Aarav Desai`, Std. 11, Gujarati, Commerce | Two indistinguishable registrations with selection withheld |
| `Nira Shah` | Std. 11 English Commerce and a temporary download service state |
| `Shah` | More than eight raw matches, so the portal asks for a narrower search |
| `No such student` | No results, with an edit action and the exam office phone links |

## Implementation boundaries

- `components/HallTicket.tsx` owns the four stages, focus, request cancellation, announcements and recovery. The form, verification, results and preview have separate components and share a scoped stylesheet.
- `lib/hall-ticket.mjs` and its type declarations define the academic transitions, filters, validation and response shapes. The client request boundary carries only the active criteria, a verification proof or a match reference.
- `lib/hall-ticket-demo-api.mjs` issues short-lived in-memory demo proofs and binds match references to the latest verified search in that session. The route checks the environment before parsing any action and serves responses with `Cache-Control: no-store`. The dataset remains in the server-side fixture module.
- The download view supports released, unreleased, missing PDF and temporary service states in its contract. The sample records use only the three unavailable states. An available document will require a future same-origin server endpoint.

## Production mapping and office decisions

| Domain field | Production mapping to confirm |
| --- | --- |
| Student reference and registered name | A stable server-only row identifier and the registered display name. Confirm the approved lookup inputs and handling of duplicates. |
| `currentStandard` and `admissionStandard` | Confirm which standard the source stores. Map current 8 to admission 9, current 9 to admission 10, and current 10 to admission 11 explicitly. |
| `medium`, `stream` and board | Map the office's approved values and valid combinations. Medium and board are separate fields. Confirm how the source records Science and Commerce for Std. 11. |
| `seat` | Read as a text value and preserve leading zeros. |
| Exam date and centre | Use the confirmed examination date of 20 December 2026 and the registration's approved centre assignment. Confirm official centre labels before exposing a centre filter. |
| Document and release status | Confirm the authoritative release switch and per-record PDF reference. Keep the storage identifier on the server and gate the document endpoint on the approved release and access rules. |

Phase 03C can replace simulated verification at the API boundary with Cloudflare Turnstile and server-side Siteverify. A production service should define rate limits for verification, search and document access, with recoverable responses when requests are limited. [Turnstile server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

Phase 03D still needs an office decision on who may see a registration or its PDF, what information can distinguish similar names, which values may be logged and how long to retain them. Names and academic filters alone can expose registrations through repeated lookups. CAPTCHA reduces automated abuse. Record-level access requires its own server-side authorization decision for each request. [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

The UI and contracts are ready for Phase 03B mapping against an approved schema. Live release depends on confirmed mappings, the office's access and release decisions, and verification and document checks for the production paths.

## Verification

- The Turbopack production build, standalone TypeScript check, scoped Next.js lint and all 10 Node tests passed.
- Chrome ran the form, verification, matching and preview stages at all 12 requested widths. The additional 390 × 420, 320 × 480 and 844 × 390 checks covered short and landscape layouts, including returning focus to the name field.
- Browser checks covered the two homepage Hall Ticket entry points, keyboard order and focus, reduced motion, normalization, stream filtering, request cancellation, duplicate submission prevention, recovery, reset and the disabled PDF action. The page had zero unexpected console errors or hydration warnings. The deliberately injected error responses are listed in the walkthrough.
- A production server started with `MAHAVIRAA_DEMO=true` rendered the release notice and returned HTTP 503 for verification, search and ticket requests. The checked public JavaScript chunks contained no fixture records.

## Files changed

- Homepage and route integration in [app/page.tsx](../app/page.tsx) and [app/api/hall-ticket/route.ts](../app/api/hall-ticket/route.ts).
- Workflow in [HallTicket.tsx](../components/HallTicket.tsx), [StudentSearchForm.tsx](../components/hall-ticket/StudentSearchForm.tsx), [VerificationStep.tsx](../components/hall-ticket/VerificationStep.tsx), [StudentSearchResults.tsx](../components/hall-ticket/StudentSearchResults.tsx), [HallTicketPreview.tsx](../components/hall-ticket/HallTicketPreview.tsx) and [hall-ticket.module.css](../components/hall-ticket/hall-ticket.module.css).
- Contracts and request client in [hall-ticket.mjs](../lib/hall-ticket.mjs), [hall-ticket.d.mts](../lib/hall-ticket.d.mts) and [hall-ticket-client.ts](../lib/hall-ticket-client.ts).
- Demo fixtures and route handler in [demo.mjs](../lib/demo.mjs), [demo.d.mts](../lib/demo.d.mts), [hall-ticket-demo-api.mjs](../lib/hall-ticket-demo-api.mjs) and [hall-ticket-demo-api.d.mts](../lib/hall-ticket-demo-api.d.mts).
- Tests in [demo.test.mjs](../tests/demo.test.mjs) and [hall-ticket-workflow.test.mjs](../tests/hall-ticket-workflow.test.mjs), with run instructions in the [README](../README.md) and browser captures in the [Phase 03A walkthrough](../artifacts/phase-03a/index.md).
