# Mahaviraa Results integration — Phases 07B–07D

This directory contains the separate read-only Results Apps Script project. Use the [permanent production configuration](../../docs/results-production.md) for the one-time existing-deployment update and Vercel setup. Keep Vercel final permanently and use the standalone Script Property off/final as the remote switch.

## Confirmed spreadsheet mapping

Use the **same spreadsheet ID as the working Mahaviraa Hall Ticket adapter**, and tab **`Mahaviraa Hall Ticket`**. Copy the ID from its private `MAHAVIRAA_SPREADSHEET_ID` property during a later authorized rollout. Do not edit the sheet.

The office confirmed **B StudentName, C Standard, D Medium, I SeatNo, P Marks, Q Scholarship PR, R Rank**. [mahaviraa-mapping.json](mahaviraa-mapping.json) contains the exact mapping. Set `MAHAVIRAA_RESULTS_HEADER_MAP` to its `headerMap` object. The `mahaviraa` dataset pins these exact descriptors and tab name; missing, renamed, moved, duplicate or overlapping headers fail closed. Fictional synthetic datasets remain configurable for tests.

| Mapping key | Required | Meaning |
| --- | --- | --- |
| `StudentName` | Yes | Student's name |
| `AdmissionStandard` | Yes | Admission standard, or the current-standard column with the explicit conversion below |
| `SeatNo` | Yes | Full formatted seat number, including leading zeros |
| `Marks` | Yes | Marks out of 100, blank or AB |
| `ScholarshipPercentage` | Yes | Office-entered numeric percentage or percent-formatted value |
| `Rank` | Yes | Office-entered positive integer |
| `Medium` | Yes for Mahaviraa | Student search summary; optional only for synthetic fixtures |

Exact `MAHAVIRAA_RESULTS_HEADER_MAP` JSON:

```json
{
  "StudentName": { "column": "B", "header": "StudentName" },
  "AdmissionStandard": { "column": "C", "header": "Standard" },
  "Medium": { "column": "D", "header": "Medium" },
  "SeatNo": { "column": "I", "header": "SeatNo" },
  "Marks": { "column": "P", "header": "Marks" },
  "ScholarshipPercentage": { "column": "Q", "header": "Scholarship PR" },
  "Rank": { "column": "R", "header": "Rank" }
}
```

The fictional [field mapping](fixtures/field-mapping.json) intentionally uses **T/V/X** to keep configurable-mapping tests separate from the confirmed production mapping. It is not the production setup file.

Set `MAHAVIRAA_RESULTS_STANDARD_KIND` to `admission` or `current`. `MAHAVIRAA_RESULTS_VALUE_MAP` must contain a `standard` dictionary of exact source values to canonical strings. For `admission`, outputs must be `9`, `10`, or `11`. For `current`, outputs must be `8`, `9`, or `10`; the adapter then maps these to admission standards `9`, `10`, or `11`, as Hall Ticket does. If Medium is mapped, also provide a `medium` dictionary. For example, **fictional values only**:

```json
{"standard":{"VIII":"8","IX":"9","X":"10"},"medium":{"ENG":"English","GUJ":"Gujarati"}}
```

The Sheets API uses `FORMATTED_VALUE`. Lost leading zeros cannot be reconstructed; the formatted sheet value is authoritative. Matching is case-insensitive and exact for seat searches. Duplicate seat numbers exclude all affected rows, including duplicates on otherwise invalid rows. Reads are limited to 5,000 identity rows; larger datasets fail closed. Search never reads the marks/scholarship/rank columns. Selected-result lookup rechecks identity and duplicates and reads only that row's result cells. Sheets does not provide a transactional snapshot across these calls; concurrent office edits may require a new lookup.

## Result semantics

- Marks `0` through `100`, including plain decimals, are declared. Blank is pending; `AB`, case-insensitive, is absent. Invalid marks return `office-review` without any score fields.
- Scholarship accepts `25`, `25%`, or another plain decimal from 0 to 100. `0` is valid. It is never calculated from marks. Invalid, blank or pending values become `null`, displayed as **To Be Declared**.
- Rank accepts a positive safe integer only. Blank, pending or invalid values become `null`, displayed as **To Be Declared**. Rank is never calculated.
- Absent, pending and office-review responses contain identity, status and publication only; scholarship and rank are not leaked.
- Permanent publication uses the existing final contract, which reads all three supplied fields. Blank scholarship/rank independently display To Be Declared. The legacy provisional contract withholds both fields and remains only for compatibility.

## Independent private configuration

Website/server environment variables (none use `NEXT_PUBLIC_`):

| Variable | Required value |
| --- | --- |
| `MAHAVIRAA_RESULTS_PUBLICATION` | final permanently on Vercel after the one-time website deployment; off remains a local emergency override |
| `MAHAVIRAA_RESULTS_DATASET` | `synthetic` for fictional local tests; `mahaviraa` for production |
| `MAHAVIRAA_RESULTS_ORIGIN` | Exact approved HTTPS origin without a path/trailing slash; HTTP loopback only outside production |
| `MAHAVIRAA_RESULTS_APPS_SCRIPT_URL` | Separate canonical `https://script.google.com/macros/s/DEPLOYMENT_ID/exec` URL |
| `MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET` | Dedicated 64-character lowercase hex Results signing secret |
| `MAHAVIRAA_RESULTS_SESSION_SECRET` | Different dedicated 64-character lowercase hex secret |

Both secrets must differ from the Hall Ticket signing, verification and local operator secrets. CAPTCHA and grant keys also include the Results purpose, environment, origin, dataset and publication stage. Changing stage invalidates old grants and challenges.

Properties on the **separate Results Apps Script project**, to configure only during a later authorized rollout:

| Property | Value |
| --- | --- |
| `MAHAVIRAA_RESULTS_SIGNING_SECRET` | Matches the website Results signing secret |
| `MAHAVIRAA_RESULTS_DATASET` | `mahaviraa` for the approved existing sheet |
| `MAHAVIRAA_RESULTS_PUBLICATION` | off for preparation/withdrawal, final to publish remotely |
| `MAHAVIRAA_RESULTS_SPREADSHEET_ID` | Same spreadsheet ID as Hall Ticket |
| `MAHAVIRAA_RESULTS_SHEET_TAB` | `Mahaviraa Hall Ticket` |
| `MAHAVIRAA_RESULTS_HEADER_MAP` | Approved column/header descriptor JSON above |
| `MAHAVIRAA_RESULTS_STANDARD_KIND` | `current` or `admission` |
| `MAHAVIRAA_RESULTS_VALUE_MAP` | Approved standard and optional medium dictionaries |

The manifest enables Google Sheets API v4 with `spreadsheets.readonly` only. Do not enable spreadsheet write/Drive scopes. Script Properties are written only for the separate signed-request nonce ledger. The manifest keeps web-app access restricted by default; deployment identity/access settings remain a later rollout decision.

After a future deployment is authorized and its private configuration is set, the operator command is:

```powershell
node --env-file=.env.local integrations/google-apps-script-results/health.mjs
```

This signs a `health` request and reads row 1 only, even when publication is off. Output is restricted to dataset/header-validation status. There is no public health endpoint. This phase's tests do not run this command or contact Google.

## Backend API

- `GET /api/results/status`: `{open, publication}`, derived from signed remote metadata and the local safety setting. Off, failure or invalid remote status closes the interface.
- `GET /api/results/challenge`: local six-character PNG with `X-Results-Challenge` token. Closed when unpublished.
- `POST /api/results`: same-origin JSON, maximum 8 KiB. All operations are closed when unpublished.
  - Search: `{"operation":"search","name":"Fictional Mira","captcha":{"token":"...","answer":"..."}}`, or `seat` instead of `name`. Name search supports optional `admissionStandard`/`medium` filters. Seat search has no filters. Maximum ten matches; `truncated` prompts refinement. Responses contain only name, admission standard, seat, optional medium and opaque `ref`.
  - Selected result: `{"operation":"result","ref":"<returned opaque ref>"}`, using the search's browser cookie. No arbitrary seat or upstream student reference is accepted.
  - Reset: `{"operation":"reset"}`; clears only the Results cookie.

CAPTCHA reuse is limited per instance. One search grants access to its returned registrations for five minutes. Results uses `__Host-mahaviraa-results-public`, separate from every Hall Ticket cookie. Cookies are Secure/HttpOnly/SameSite=Strict. All responses use private/no-store. Local HTTP clients must account for Secure cookie handling; tests pass fictional cookies explicitly.

## Limits and remaining work

No Redis, Turnstile, external CAPTCHA or new dependencies are included. CAPTCHA verification and AES-GCM grants reuse Hall Ticket primitives with unchanged Hall Ticket defaults. Request signatures reuse its exact timestamp/nonce protocol. Apps Script has its own locked nonce ledger, capped at 128 live requests per 90-second window; it does not share Hall Ticket's ledger or quota budget, although Google account/project quotas may still apply.

Rate limits (per minute: challenge 45, search 24, result 30, reset 20) and CAPTCHA replay maps are bounded and **per process**, not distributed. They reset on restart and cannot prevent CAPTCHA replay across separate instances. CAPTCHA does not establish student identity. Grants are replayable until expiry; reset clears the browser cookie, not a server-side revocation record. A non-Vercel/missing trusted-IP header uses a shared fallback rate bucket. Never log request bodies, scores, cookies, tokens or secrets.

Before release, verify the confirmed mapping, standard/value conventions, independent secrets/origin, Google access and approved Mahaviraa artwork. During preparation, keep the remote Script Property off. The authorized one-time Vercel deployment can use final while the remote gate keeps search closed.

Offline validation:

```powershell
node --test tests/results-mapping.test.mjs tests/results-api.test.mjs
node --test tests/hall-ticket-*.test.mjs
npx --no-install tsc --noEmit
npm run build
```

All fixtures are fictional. Automated tests execute the Apps Script source in a mocked VM and never contact the spreadsheet, Google or a deployed service.
