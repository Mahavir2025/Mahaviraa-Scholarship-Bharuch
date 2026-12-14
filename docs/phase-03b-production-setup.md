# Phase 03B Mahaviraa Hall Ticket production setup

For the latest official dataset decision, see the [office activation checklist](office-activation-checklist.md). The office will reuse **Web Hall Ticket Samarthya** for the designated Mahaviraa tab. Keep the separate fictional preflight described below.

Phase 03B.1 delivers the server adapter, a standalone read-only Apps Script and offline integration tests. Use the private health command to validate the Google-side setup. Phase 03C.1 adds the verification and document routes. They return HTTP 503 until all live configuration and approved deployment bindings are installed. [Phase 03C verification and release setup](phase-03c-verification-setup.md)

## Before using the official account

Run `npm test` from the Mahaviraa project root. The test harness runs the actual [Apps Script entry point](../integrations/google-apps-script/Code.gs) and [sheet mapping](../integrations/google-apps-script/Students.gs) in a local VM. It simulates the Google methods with the [fictional CSV](../integrations/google-apps-script/fixtures/students.csv) and exchanges signed requests through the actual Node adapter. The CSV contains parser fixtures for URL formats. Those values do not identify real Drive files. Google authorization, the deployed web app and real Sheets or Drive connectivity require the account preflight below.

## Account setup and first preflight

1. **Create the Mahaviraa spreadsheet.** Sign in to the authorized Mahavir Classes account and create a new, restricted Mahaviraa Hall Ticket spreadsheet in Google Sheets. Keep sharing limited to the authorized exam team. Create a separate synthetic spreadsheet for preflight. Use a separate Apps Script project and a distinct signing secret for each spreadsheet so the preflight cannot reach official rows.
2. **Create the tab.** Add one dedicated hall-ticket tab in each spreadsheet. Name them clearly, for example `Hall Tickets` and `Hall Tickets Synthetic`. Record each exact tab name and its spreadsheet ID. The ID is the part between `/d/` and `/edit` in the Sheets URL. Keep IDs in the approved configuration.
3. **Confirm headers.** Put column labels in row 1 with unique names. Have the exam office confirm the actual headers for the logical fields in the mapping table below. Treat the [example mapping](../integrations/google-apps-script/fixtures/field-mapping.json) as an example for the synthetic tab. Include only the approved ticket columns in the dedicated official tab.
4. **Preserve seat text.** Select the seat column before entering data and choose **Format → Number → Plain text**. For CSV import, clear conversion of text to numbers, dates and formulas when offered, then confirm a fictional seat such as `000201` visibly retains all six characters. If the original values were already stripped, obtain the correct text from the exam office.
5. **Create the standalone script.** Open the Apps Script dashboard under the authorized account and select **New project**. Use a distinct Mahaviraa name for each project and start with the synthetic project. [Standalone Apps Script projects](https://developers.google.com/apps-script/guides/standalone)
6. **Install the source.** Replace the contents of `Code.gs` with the [Mahaviraa Code.gs](../integrations/google-apps-script/Code.gs). Add a script named `Students` and paste [Students.gs](../integrations/google-apps-script/Students.gs). Under **Project Settings**, show `appsscript.json`, then replace it with the [provided manifest](../integrations/google-apps-script/appsscript.json). Save the project. [Editing the Apps Script manifest](https://developers.google.com/apps-script/concepts/manifests)
7. **Add Script Properties.** In **Project Settings → Script Properties**, add the entries in the properties table below. Use `synthetic` and `false` for the first preflight. For the synthetic tab, paste the `headerMap` and `valueMap` objects from the example as separate JSON values. PowerShell commands below print each object on one line for pasting. [Script Properties](https://developers.google.com/apps-script/guides/properties)

   ```powershell
   node -p "JSON.stringify(require('./integrations/google-apps-script/fixtures/field-mapping.json').headerMap)"
   node -p "JSON.stringify(require('./integrations/google-apps-script/fixtures/field-mapping.json').valueMap)"
   ```

8. **Generate the signing secret.** In a private local PowerShell window, run the command below once per project. Put the generated 64-character lowercase hex value into `MAHAVIRAA_SIGNING_SECRET` in Apps Script and `MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET` in the matching server environment. Store it in the approved password manager or secret store. Keep it out of chat, logs and source control.

   ```powershell
   node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

9. **Confirm read-only permission.** Check that **Services** lists **Google Sheets API** v4 and the manifest requests `https://www.googleapis.com/auth/spreadsheets.readonly`. The executing account needs read access to the specific spreadsheet. For a standard Google Cloud project, enable **Google Sheets API** in its API library. Review the Google authorization prompt and grant only the expected access. [Advanced Sheets service](https://developers.google.com/apps-script/advanced/sheets) · [Read-only scope for reading values](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get)
10. **Deploy the synthetic web app.** In **Deploy → New deployment**, choose **Web app** and **Execute as Me**. The checked-in manifest starts with owner-only access. The unattended Node request requires the access choice that permits signed-out requests, shown as **Anyone** when the Workspace policy allows it. Obtain the account owner's approval before enabling that choice. The spreadsheet remains restricted, and the web app requires a valid signed request before reading it. If that access choice is unavailable, leave it restricted and resolve the Workspace policy before continuing. Copy the versioned `/exec` URL. [Web app deployment and execution identity](https://developers.google.com/apps-script/guides/web)
11. **Configure Mahaviraa Next.js for the preflight.** In a fresh shell use a git-ignored `.env.local` in the Mahaviraa project. Add the values below, retaining the rest of the existing file. Paste the new synthetic `/exec` URL and the matching dedicated secret. A matching existing shell environment variable can take precedence over the file. Start Next.js only if you need to check the public release notice. The health command runs separately.

    ```dotenv
    MAHAVIRAA_DEMO=false
    MAHAVIRAA_HALL_TICKET_MODE=live
    MAHAVIRAA_LIVE_DATASET=synthetic
    MAHAVIRAA_APPS_SCRIPT_URL=
    MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET=
    MAHAVIRAA_LIVE_PDF_RELEASE=false
    ```

12. **Run the first health check.** From the project root, run the command below. Expect `dataset` to be `synthetic`, `headersValid` to be `true` and `released` to be `false`. With the supplied CSV and unchanged mapping, expect `totalRows=12`, `usableRows=9`, `invalidRows=1`, `duplicateSeatNumbers=1` and `validPdfReferences=2`. The two PDF references in this fixture check URL format only. The command reports counts and status, with no row contents.

    ```powershell
    node --env-file=.env.local integrations/google-apps-script/health.mjs
    ```

13. **Validate the actual mapping.** Review the official source headers and distinct class, medium and stream values with the exam office. Apply that mapping to a synthetic replica of the approved schema, run health again and reconcile the counts. Check that `MAHAVIRAA_STANDARD_KIND` reflects what the source column stores. Investigate missing headers, unrecognized values, and every duplicate seat. Switch the approved project and its server configuration to the `mahaviraa` dataset only after those checks and account approval.
14. **Test fictional records before accessing actual records.** Run the offline suite against the checked-in fixtures and verify the deployed synthetic health counts. Once the approved session and access integration is implemented, exercise the full lookup and preview against the synthetic deployment first. Include duplicate names, Science and Commerce filtering, a leading-zero seat, an invalid URL, a missing document and an unreleased ticket. Keep the official source isolated until this preflight passes.
15. **Approve verification and record access.** Confirm the exam office's authorization policy, permitted search fields and disambiguators. Configure Mahaviraa Turnstile and bind the approved policy, durable store and trusted network identity using the [Phase 03C setup](phase-03c-verification-setup.md). CAPTCHA verification and authorization to see a particular student's record are separate decisions.
16. **Check official PDF availability.** Use only the exam office's approved official PDF URL column. Under the approved access policy, verify the exact file belongs to the selected registration, is a PDF, opens with the intended permissions and handles a resource key when required. During preflight, perform this check with an authorized fictional document and the official release gates off. Review the document generation column separately. A valid URL-format count does not verify file presence, permissions or MIME type. [Drive resource keys](https://developers.google.com/workspace/drive/api/guides/resource-keys)
17. **Enable release after approval.** After the [Phase 03C verification and delivery checks](phase-03c-verification-setup.md) pass and the exam office approves release, set `MAHAVIRAA_RELEASE_ENABLED=true` in the authorized Apps Script and `MAHAVIRAA_LIVE_PDF_RELEASE=true` in the server environment. Reload the server, verify the release status and exercise the approved access path. Both release flags still require the independent verification and record-access gates.
18. **Disable safely when needed.** Set both release switches to `false`. Set `MAHAVIRAA_HALL_TICKET_MODE=off` and restart or redeploy the Next.js service if the integration should stop entirely. Confirm the public notice and HTTP 503. If the endpoint or secret needs revocation, archive the web app from **Deploy → Manage deployments** and rotate the secret before bringing it back. [Manage Apps Script deployments](https://developers.google.com/apps-script/concepts/deployments)

## Apps Script properties

| Property | Value |
| --- | --- |
| `MAHAVIRAA_DATASET` | `synthetic` for the isolated fictional tab or `mahaviraa` for the approved official tab. Must match the Node adapter setting. |
| `MAHAVIRAA_SPREADSHEET_ID` | ID of the one authorized Mahaviraa spreadsheet for this deployment. |
| `MAHAVIRAA_SHEET_TAB` | Exact tab name of the authorized dataset. The request cannot override it. |
| `MAHAVIRAA_SIGNING_SECRET` | Dedicated 64-character lowercase hexadecimal secret. |
| `MAHAVIRAA_STANDARD_KIND` | `current` or `admission`, according to the source column. |
| `MAHAVIRAA_HEADER_MAP` | JSON object mapping logical fields to row 1 labels. |
| `MAHAVIRAA_VALUE_MAP` | JSON object containing `standard`, `medium`, `stream` and optional `generation` maps, each keyed by source values. |
| `MAHAVIRAA_RELEASE_ENABLED` | `false` by default. Only exact `true` enables the script release gate. |
| `MAHAVIRAA_REQUEST_NONCES` | Managed by the script. Leave unset on first install and let the script update it. |

### Logical field mapping

| Logical field | Meaning |
| --- | --- |
| `StudentName`, `Standard`, `Medium`, `SeatNo` | Required. Map the registered name, source class, medium and unique seat text. Duplicate seats are excluded from selection and lookup. |
| `Stream` | Configure for Std. 11 records. Map approved source abbreviations to `Science` or `Commerce`. Other admission standards have no stream. |
| `Board`, `Center` | Optional board and registration centre. Filter choices come from valid records in the configured deployment. |
| `ExamCenter`, `ExamClass` | Optional exam venue and approved class or room label. These are independent of the registration centre and the admission standard. |
| `PdfUrl` | Optional visible Google Drive URL text. A link whose visible cell text is a label requires a separate URL column. |
| `DocumentStatus` | Optional generator status. Map source values to `generated` or `pending` through the `generation` map. Missing or unmapped status reports `unknown`. |

Header matching ignores case and excess whitespace. A mapped header must appear exactly once. Configure `standard` values as `8`, `9`, `10` for current or `9`, `10`, `11` for admission. The adapter keeps both values, with current 8 mapping to admission 9, current 9 to admission 10 and current 10 to admission 11. Use the actual approved medium values in the `medium` map. The synthetic codes and centre names are placeholders.

## Server contract, diagnostics and access

- `mock` uses the existing demo contract only with `NODE_ENV=development` and `MAHAVIRAA_DEMO=true`. `off` closes the public route. `live` selects the private adapter configuration. Public requests additionally require the Phase 03C deployment bindings. Bad or missing live settings fail with a controlled unavailable response. `synthetic` is rejected by the live adapter in production.
- The Node adapter signs the exact UTF-8 JSON payload with HMAC-SHA256. It includes the protocol version, operation, dataset, timestamp, random nonce and input. The script validates the MAC, dataset and request shape before making a read. Requests expire after 90 seconds and allow at most 10 seconds of future clock skew. Under the script lock, a persistent ledger records accepted nonces until expiry. The ledger rejects repeats and refuses new work at 128 active nonces, keeping unexpired entries. This is a backend replay and capacity guard. Plan the per-visitor application limits and expected exam-day volume separately. [Apps Script locks](https://developers.google.com/apps-script/reference/lock/lock-service) · [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)
- The adapter sends requests only to the configured Google `/exec` endpoint. One Content Service redirect to `script.googleusercontent.com` is followed as a GET without resending the signed body. Upstream failures, timeouts or non-JSON responses become controlled errors. `INVALID_HEADERS` points to the header map or the first row, `CONFIGURATION` to Script Properties, `DATASET_MISMATCH` to the selected environment, and `UNAUTHORIZED` to the dedicated secret or clock. For `UNAVAILABLE` and `UPSTREAM_TIMEOUT`, verify deployment access, the tab name and Sheets availability without logging signed requests or row data. [Content Service redirect behavior](https://developers.google.com/apps-script/guides/content)
- The [live policy contract](../lib/server/hall-ticket-live.d.mts) requires verified session validation, rate-limit admission, and an authorization decision before reading student data. Record and ticket operations additionally require the explicitly selected reference. PDF delivery also requires the Node release flag, an affirmative download decision, the Apps Script release flag, and a valid Drive descriptor. Pass only a future same-origin document action to the browser after authorization. Keep internal references and Drive destinations on the server.

The office still needs to confirm final headers and valid combinations, what information can distinguish duplicate registrations, who may access each student's ticket, PDF sharing and retention rules, and the exam-day traffic and release policy. The implementation is ready for the authorized synthetic account preflight. Real-account connectivity and public release remain gated on those decisions and the verification work.

## Phase 03B.1 verification

- All 22 Node tests passed, including the original 10 and 12 new offline integration and security tests. The Turbopack production build, standalone TypeScript checks, scoped lint and Apps Script lint passed.
- The 1440px and 390px Chrome runs completed demo verification, matching, selection, preview, retry and reset. The inspected hero, registration and preview captures were pixel-identical to Phase 03A. Chrome reported zero unexpected console errors or hydration warnings.
- The production build returned HTTP 503 for public mock operations even with `MAHAVIRAA_DEMO=true`. A second local production run with `live` selected and blank settings showed the release notice and returned HTTP 503 for verification, search, ticket and health probes. The separate CLI also failed with `UNAVAILABLE` for blank configuration.

## Implementation files

- [Node live adapter](../lib/server/hall-ticket-live.mjs), [typed contract](../lib/server/hall-ticket-live.d.mts), [mock mode selection](../lib/demo.mjs) and [environment example](../.env.example).
- [Apps Script entry point](../integrations/google-apps-script/Code.gs), [mapping and data operations](../integrations/google-apps-script/Students.gs), [manifest](../integrations/google-apps-script/appsscript.json), [health command](../integrations/google-apps-script/health.mjs), [synthetic header and value mapping](../integrations/google-apps-script/fixtures/field-mapping.json) and [fictional fixture](../integrations/google-apps-script/fixtures/students.csv).
- [Offline integration tests](../tests/hall-ticket-live.test.mjs), [VM transport fixture](../tests/fixtures/apps-script.mjs), [README](../README.md) and [Phase 03A run instructions](phase-03a.md).
