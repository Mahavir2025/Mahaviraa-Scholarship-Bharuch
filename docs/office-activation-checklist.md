# Mahaviraa office activation checklist

Use this checklist with the authorized Mahavir Classes account. Keep student records and credentials out of email, chat, screenshots and repository files. The public information page, Hall Ticket, Answer Keys and clarification each have their own approval. The confirmed examination date is Sunday, 20 December 2026, in IST.

## 1. Approve the public information page

- [ ] Confirm the approved HTTPS domain, hosting environment, office contact details and examination wording. Review the mobile and desktop audit screenshots.
- [ ] Confirm that the Preparation Kit opens from the navbar and hero in a new tab without requesting access. The kit uses its own release configuration. Confirm that Hall Ticket displays Coming Soon, answer keys are unpublished and clarification is closed. Keep `MAHAVIRAA_HALL_TICKET_MODE=off` and the Hall Ticket release switches closed during this review.
- [ ] Verify certificate, HTTP-to-HTTPS redirect, supported Node runtime, status-code monitoring and no-store behavior for the home page, examination state endpoint and private API. Keep preview deployments protected and verify their `noindex` status.
- [ ] After public launch approval, set `MAHAVIRAA_PUBLIC_ORIGIN` to the exact approved lowercase HTTPS origin with no trailing slash. Set `MAHAVIRAA_INDEX_PUBLIC_SITE=true` when indexing is approved. Check the canonical URL, social preview and sitemap on that host. Leave indexing disabled in every preview environment.

## 2. Prepare an isolated fictional Hall Ticket preflight

- [ ] Use a separate restricted **synthetic** spreadsheet and Apps Script project. Start with the supplied fictional CSV and record the exact spreadsheet ID, tab and header labels. Set the seat column to plain text so leading zeros survive import. Keep the actual student sheet separate.
- [ ] Install the checked-in `Code.gs`, `Students.gs` and manifest. Confirm read-only Sheets access and one deployed web app per approved dataset. Set the script's `MAHAVIRAA_DATASET`, `MAHAVIRAA_SPREADSHEET_ID`, `MAHAVIRAA_SHEET_TAB`, `MAHAVIRAA_STANDARD_KIND`, `MAHAVIRAA_HEADER_MAP`, `MAHAVIRAA_VALUE_MAP` and private `MAHAVIRAA_SIGNING_SECRET`. Keep `MAHAVIRAA_RELEASE_ENABLED=false`. Leave the replay nonce property to the script.
- [ ] In the private server environment set the matching synthetic `MAHAVIRAA_LIVE_DATASET`, `MAHAVIRAA_APPS_SCRIPT_URL` and `MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET`. Keep `MAHAVIRAA_LIVE_PDF_RELEASE=false`. Run the Phase 03B private health check and reconcile the aggregate counts and mapping. This checks the approved synthetic connection without opening the public portal. [Exact Apps Script and health steps](phase-03b-production-setup.md)

## 3. Prove Hall Ticket access before requesting live approval

- [ ] Use the office-confirmed spreadsheet **Web Hall Ticket Samarthya** for the eventual official dataset. The office will create and populate the proposed `Mahaviraa Hall Ticket` tab later. Obtain the file ID, exact tab name, column headings and class, medium and stream mappings from the office. Confirm the Mahaviraa schema independently.
- [ ] Keep Mahaviraa's standalone Apps Script independent. Set `MAHAVIRAA_SHEET_TAB` to the exact Mahaviraa tab in its own script properties and limit the adapter's reads to that tab. Leave the existing Genius 360 tabs and container-bound Apps Script in place. Shared spreadsheet tabs are not independent permission boundaries. Verify the file-level sharing and script account's access to all content in the file before authorizing record access.
- [ ] Approve how each visitor proves entitlement to a particular registration. Document handling of similar names, guardian access, allowed search information, and student-record and PDF retention. Turnstile checks automated abuse. A separate approved identity and entitlement policy must govern record access.
- [ ] Provide the approved Mahaviraa Turnstile hostname and dedicated widget keys. Use `MAHAVIRAA_HALL_TICKET_ORIGIN`, `MAHAVIRAA_TURNSTILE_SITE_KEY`, `MAHAVIRAA_TURNSTILE_SECRET_KEY` and a separate `MAHAVIRAA_VERIFICATION_SESSION_SECRET`. Only the public widget key may reach the browser.
- [ ] Have engineering install the policy, verified ingress identity and shared durable store in the deployment bindings. Prove atomic session replacement, TTLs, challenge claim, rate limits and fail-closed behavior across instances. Verify Apps Script replay locking, ledger capacity and Sheets quotas on the approved synthetic deployment.
- [ ] Run the fictional lookup, similar-name, denied-access, expired-session, replay, selection, leading-zero seat and PDF cases on the authorized HTTPS preflight. Use an approved fictional PDF and confirm access from the intended account. Recheck the physical file type, registration match and permissions. [Phase 03C access and rollout steps](phase-03c-verification-setup.md)
- [ ] After written approval and successful multi-instance preflight, configure the authorized Mahaviraa dataset and script, then verify both PDF release switches. The public homepage shows the form only when the website PDF release switch is explicitly enabled and the live portal is available. Backend authorization and both PDF switches still govern actual delivery.

## 4. Approve publication and official schedules

- [ ] Confirm exam start and end times if known. Configure only approved boundaries in `MAHAVIRAA_EXAM_LIFECYCLE_CONFIG`, using an explicit IST offset. An empty end time keeps subsequent messaging neutral.
- [ ] Confirm the answer-key categories and check the approved folder or PDF links from a signed-out browser. In `MAHAVIRAA_ANSWER_KEYS_CONFIG`, enable the catalogue and mark only approved entries `published: true`. For a scheduled release, enter `answerKeysPublishAt` in the lifecycle configuration and apply both settings together. For manual release, leave that timestamp absent.
- [ ] Confirm the separate official clarification responder URL and opening approval. Configure the independent form switch and any approved opening or closing time. Verify that the form accepts responses only in the intended period and asks for only approved information.
- [ ] Add a confirmed result date as informational text. Enable the result resource separately, once the public destination is approved and verified. [Resource formats and release states](phase-04a-answer-keys.md) · [Lifecycle and release timing](phase-04b-examination-lifecycle.md)

## 5. Roll back safely

1. **Hall Ticket.** Turn both PDF release switches off. Set `MAHAVIRAA_HALL_TICKET_MODE=off` and apply the change everywhere for full shutdown. Verify the closed notice and HTTP 503 for lookup and PDF. To revoke sessions, rotate the session secret and clear the approved durable session state following the deployment runbook. Revoke Drive access for previously disclosed PDFs as appropriate.
2. **Public resources.** To withdraw the Preparation Kit set `MAHAVIRAA_PREPARATION_KIT_CONFIG` to `{"enabled":false}`. For Answer Keys, clarification or results, disable the affected catalogue, item, form or result approval. Apply the change on every instance and test from a fresh browser. Active tabs normally detect manual changes within five minutes. Restrict Drive sharing or close form responses at Google to withdraw access from already-disclosed links. Downloaded files cannot be recalled by the website.
3. **Public information and indexing.** Disable indexing on all hosts and verify fresh `noindex` output. Roll back to the last approved build with resource switches closed if needed. Keep the informational page reachable where possible while resolving the issue. Record who approved the change, the time in IST and what was verified.

The exact office-dependent values and GO/NO-GO decisions are recorded in the [Phase 05A audit](phase-05a-final-audit.md).
