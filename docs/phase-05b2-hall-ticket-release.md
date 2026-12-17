# Phase 05B.2 Hall Ticket release

The website can deploy with Hall Ticket closed. Enable public lookup only after the office approves publication by student name or seat number and the approved Drive document passes acceptance. The built-in CAPTCHA checks a short-lived code. It does not establish a student’s identity or relationship to a registration.

## Vercel environment

In the existing Mahaviraa Vercel project, confirm the connected repository is `Mahavir2025/Mahaviraa-Scholarship-Bharuch` and the Production Branch is `main`. Use the existing Next.js build settings and domain assignments. Add the following to **Settings → Environment Variables → Production** for the closed deployment. Preserve the existing approved site origin, indexing, and Preparation Kit configuration. Preview and alternate hosts should keep both public flags closed. [Vercel environment scopes](https://vercel.com/docs/environment-variables)

```dotenv
MAHAVIRAA_DEMO=false
MAHAVIRAA_HALL_TICKET_MODE=live
MAHAVIRAA_LIVE_DATASET=mahaviraa
MAHAVIRAA_APPS_SCRIPT_URL=https://script.google.com/macros/s/<MAHAVIRAA_DEPLOYMENT_ID>/exec
MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET=<EXISTING_DEDICATED_64_CHARACTER_LOWERCASE_HEX_SECRET>
MAHAVIRAA_HALL_TICKET_ORIGIN=https://<EXISTING_APPROVED_MAHAVIRAA_HOST>
MAHAVIRAA_VERIFICATION_SESSION_SECRET=<NEW_DEDICATED_64_CHARACTER_LOWERCASE_HEX_SECRET>
MAHAVIRAA_HALL_TICKET_PUBLICATION=off
MAHAVIRAA_LIVE_PDF_RELEASE=false
MAHAVIRAA_ANSWER_KEYS_CONFIG={"enabled":false,"clarification":{"enabled":false}}
```

Use the exact approved HTTPS origin without a trailing slash. Generate the independent verification secret in a private terminal using Node.js.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The public runtime uses those two secrets. The loopback operator credentials apply only to the separate [local acceptance launcher](phase-03c2-local-acceptance.md).

## Commit and deploy after approval

Set the closed Production environment first because a push to the connected branch can automatically trigger a production deployment. Confirm that GitHub and Vercel point to the existing project and check the staged list before committing. These commands use the existing `mahavir` remote. [Vercel Git integrations](https://vercel.com/docs/git)

```powershell
Set-Location -LiteralPath 'D:\nyalkaran\mahaviraa-scholarship-bharuch'
git remote get-url mahavir
git fetch mahavir
git status -sb
git add -- .env.example README.md app components docs integrations/google-apps-script lib scripts tests
git diff --cached --check
git diff --cached --name-status
git commit -m "feat: prepare simplified Mahaviraa hall ticket release"
git push mahavir HEAD:main
```

The remote must be `https://github.com/Mahavir2025/Mahaviraa-Scholarship-Bharuch.git`. If the branch has diverged, reconcile and review the diff before pushing. Confirm that `.env.local` and `private/` are absent from the staged list. In Vercel **Deployments**, verify that Production contains the expected Git commit. Smoke-test Coming Soon, the Preparation Kit navigation, and unpublished Answer Keys and clarification. Check that the challenge, search, preview and PDF APIs return HTTP 503.

## Approve and activate publication

1. Have the office explicitly approve lookup by name alone or seat alone, the resulting disclosure of name, seat, standard, medium, classroom, venue and the linked PDF, and how long access should stay open. Verify the existence, PDF MIME type, and intended viewer and download permissions of an office-approved actual document separately in Drive. Keep file IDs and links private and leave sharing intact during testing. The aggregate health check counts supported link formats only. [Drive file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)
2. Confirm the signed health check from the repository root with `node --env-file=.env.local integrations/google-apps-script/health.mjs`. Verify the authorized deployment and aggregate counts. Use only office-authorized records for any actual-data acceptance.
3. In **Mahaviraa Hall Ticket API → Project Settings → Script Properties**, change `MAHAVIRAA_RELEASE_ENABLED` to `true` after office approval. The deployed code reads the property at request time. This activation uses the existing versioned deployment. Recheck that aggregate health reports `released: true` and reconcile the counts. [Script Properties](https://developers.google.com/apps-script/guides/properties)
4. Set `MAHAVIRAA_HALL_TICKET_PUBLICATION=public-lookup` and `MAHAVIRAA_LIVE_PDF_RELEASE=true` in Vercel **Production**, then redeploy the approved commit using the current Production environment. Verify the red Hall Ticket action in the navbar, hero and footer, the Preparation Kit link, all search variants, the preview and the approved PDF. Confirm Answer Keys and clarification are still closed. [Environment variable deployment behavior](https://vercel.com/docs/environment-variables)

## Close or roll back

For emergency PDF closure, first set `MAHAVIRAA_RELEASE_ENABLED=false` in the existing Apps Script. The download endpoint rechecks that gate on each request. To stop search and preview too, restore `MAHAVIRAA_HALL_TICKET_PUBLICATION=off` and `MAHAVIRAA_LIVE_PDF_RELEASE=false` in Vercel and redeploy, or immediately roll back the production alias to the previously verified closed deployment. A rollback restores the earlier deployment’s environment, so retain the closed values in project settings for subsequent deploys. Check Coming Soon and HTTP 503 for the public Hall Ticket APIs. Review any still-reachable enabled deployment separately. Previously disclosed Drive links are subject to Drive permissions and cannot be recalled by the website. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)

## Security and capacity

- The challenge is a six-character PNG whose token contains an authenticated expiry, nonce, and keyed answer digest. It expires after two minutes. The five-minute result grant is encrypted and authenticated in a Secure, HttpOnly, SameSite=Strict cookie and limits actions to that search and the selected record. It is a lookup grant under the office publication policy.
- Replay prevention and rate limits for the public challenge are best-effort within one running instance. A distributed caller can replay a valid challenge on a different instance within its lifetime or evade one instance’s rate limit. A copied browser grant can remain usable until expiry, and clearing the browser cookie does not revoke a previously copied grant. These are separate from the Apps Script HMAC, timestamp checks, dataset isolation and persistent replay ledger for signed upstream calls.
- The straightforward visual code is susceptible to OCR and manual solving. Name and seat lookup are enumerable and can expose matching registrations to third parties. The form provides an exam-office assistance path for visitors who cannot read the visual code. Confirm the office can handle those requests before activation.
- The Apps Script ledger currently admits up to 128 active signed requests within its 90-second window, shared across search, preview, download and diagnostic traffic. At capacity the portal returns a retry message. Verify expected peak volume and an exam-day fallback before approving public activation.

## Phase 05B.2 files

- App routes and website entry — `app/api/hall-ticket/challenge/route.tsx`, `app/page.tsx`.
- Search and campaign UI — `components/HallTicket.tsx`, `components/SiteFooter.tsx`, `components/hall-ticket/HallTicketCaptcha.tsx`, `components/hall-ticket/HallTicketWorkspace.tsx`, `components/hall-ticket/StudentSearchForm.tsx`, `components/hall-ticket/VerificationStep.tsx`, `components/hall-ticket/hall-ticket.module.css`. Removed `components/hall-ticket/TurnstileWidget.tsx`.
- Client and shared contracts — `lib/hall-ticket-client.ts`, `lib/hall-ticket.d.mts`, `lib/hall-ticket.mjs`.
- Server configuration and verification — `lib/server/hall-ticket-local-policy.mjs`, `lib/server/hall-ticket-portal.d.mts`, `lib/server/hall-ticket-portal.mjs`, `lib/server/hall-ticket-public-security.mjs`, `lib/server/hall-ticket-public.d.mts`, `lib/server/hall-ticket-public.mjs`, `lib/server/hall-ticket-runtime.ts`, `lib/server/hall-ticket-verification.mjs`.
- Test fixtures and regressions — `tests/fixtures/hall-ticket-verification.mjs`, `tests/hall-ticket-verification.test.mjs`.
- Environment and setup — `.env.example`, `README.md`, `docs/office-activation-checklist.md`, `docs/phase-03b-production-setup.md`, `docs/phase-03c-verification-setup.md`, `docs/phase-03c2-local-acceptance.md`, and this runbook.
