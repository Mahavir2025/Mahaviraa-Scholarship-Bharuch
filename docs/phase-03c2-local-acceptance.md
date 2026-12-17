# Phase 03C.2 local Hall Ticket acceptance

The private health command verifies the signed Apps Script connection independently of the browser. The public runtime has its own [publication policy and built-in CAPTCHA](phase-05b2-hall-ticket-release.md). The local acceptance server binds directly to IPv4 loopback and keeps the public homepage and its release controls separate.

## Configure an approved local operator

1. Obtain office approval for the named operator and one to eight specific registrations. Obtain those students' exact registered names and full seat numbers through the approved private channel. For general testing, use fictional registrations.
2. Put the office-approved pairs in a private UTF-8 JSON file. The shape is an array of objects with `name` and `seat` string fields. Keep leading zeros in seat strings. Keep the file under the Git-ignored `private` directory and out of chat, screenshots and reports.
3. From the repository root, convert the file to opaque references using the existing Apps Script signing secret locally. The command prints only the references. Paste the complete comma-separated result into `MAHAVIRAA_LOCAL_APPROVED_REFS`. Changing a student's normalized name or reassigning their seat requires a fresh approved reference.

   ```powershell
   node --env-file=.env.local scripts/hall-ticket-acceptance.mjs --references private/office-approved-hall-ticket-records.json
   ```

4. Generate a dedicated operator credential in a private terminal. Save it as `MAHAVIRAA_LOCAL_OPERATOR_SECRET` in `.env.local`.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

Keep this local server configuration in `.env.local`. Use the existing deployment URL and signing secret.

```dotenv
MAHAVIRAA_DEMO=false
MAHAVIRAA_HALL_TICKET_MODE=live
MAHAVIRAA_LIVE_DATASET=mahaviraa
MAHAVIRAA_APPS_SCRIPT_URL=
MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET=
MAHAVIRAA_LIVE_PDF_RELEASE=false
MAHAVIRAA_LOCAL_OPERATOR_SECRET=
MAHAVIRAA_LOCAL_APPROVED_REFS=
```

The Apps Script property `MAHAVIRAA_RELEASE_ENABLED` must be `false`. Startup verifies this with the signed, aggregate-only health operation before opening a listener. The acceptance server uses a locally generated operator credential and the approved reference list. It issues the existing Secure, HttpOnly, SameSite=Strict session cookie and uses SQLite under `private/hall-ticket-acceptance` for expiring sessions and rate counters. The local PDF route denies downloads.

## Start the loopback server

Use Node.js 22.13 or newer and start from the repository root.

```powershell
node --env-file=.env.local scripts/hall-ticket-acceptance.mjs
```

Open **http://127.0.0.1:3107/hall-ticket-acceptance** in Chrome or Edge. At the browser login prompt use **operator** as the username and the dedicated operator credential as the password. After entering search criteria, select **Verify** to start the operator session. Close the private browser window and stop the server at the end of testing.

Use only the approved records for actual-data acceptance. Verify name-only, seat-only and combined searches, select an approved result and confirm the preview against the office-approved source. Column B supplies the name, C admission standard, D medium, I seat, J classroom, and K venue. The exam date is 20 December 2026. Column M is the sole document source, and the preview should show that the PDF is unreleased.

## Verify the connection and the separate Drive check

Run the same signed aggregate-only check from the repository root.

```powershell
node --env-file=.env.local integrations/google-apps-script/health.mjs
```

Expect `dataset` to be `mahaviraa`, `headersValid` to be `true`, and `released` to be `false`. The URL-format count does not establish file existence or download permission. For an office-approved test document, verify independently in Drive using the intended account. Check that it opens, is a PDF, and can be downloaded only as the office intends. Drive metadata can confirm `mimeType: application/pdf` and `capabilities.canDownload` for the account making the read. Keep the link and file ID private and leave sharing settings intact. [Drive file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) · [Drive files.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get)

Public activation remains a separate office decision. See the [public release runbook](phase-05b2-hall-ticket-release.md).
