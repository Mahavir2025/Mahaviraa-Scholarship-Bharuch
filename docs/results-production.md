# Permanent Results configuration

The standalone Results Apps Script is the remote publication switch. Keep its publication off while preparing the release. The website can be deployed once with its permanent final configuration and will show Results Coming Soon until the remote switch opens. Current local environment settings have not been changed.

## Update the existing standalone Results deployment

1. Open the existing standalone Mahaviraa Results API Apps Script project.
2. Copy the local integrations/google-apps-script-results/Code.gs into its Code.gs. It adds the signed publicationStatus operation. Retain the existing Students.gs and appsscript.json files and all existing mapping, spreadsheet and secret properties.
3. In Project Settings, keep MAHAVIRAA_RESULTS_PUBLICATION=off.
4. Choose Deploy, Manage deployments. Edit the existing web app deployment with the pencil icon. Under Version, select New version, add a description such as Remote Results publication status, and deploy the update.
5. Retain Execute as Me (the existing office account) and access Anyone for the signed server integration. Keep the same deployment ID and /exec URL. Retain the existing read-only Sheets scope and advanced Sheets service.
6. With private local environment settings loaded, run the command below. Expect publication off. This signed operation reads Script Properties only, including the normal nonce ledger, and never opens the spreadsheet.

```powershell
node --env-file=.env.local scripts/results-publication-check.mjs
```

An older deployment lacking publicationStatus fails closed with an unavailable Results interface until this one-time update is applied.

## One-time website configuration

Use the production environment settings below. Keep secrets server-only.

```dotenv
MAHAVIRAA_RESULTS_PUBLICATION=final
MAHAVIRAA_RESULTS_DATASET=mahaviraa
MAHAVIRAA_RESULTS_ORIGIN=https://<approved-production-host>
MAHAVIRAA_RESULTS_APPS_SCRIPT_URL=https://script.google.com/macros/s/<existing-results-deployment-id>/exec
MAHAVIRAA_RESULTS_APPS_SCRIPT_SIGNING_SECRET=<existing-results-signing-secret>
MAHAVIRAA_RESULTS_SESSION_SECRET=<existing-independent-results-session-secret>
MAHAVIRAA_RESULTS_DEMO=false
MAHAVIRAA_RESULTS_LOCAL=false
```

The two secrets must be distinct 64-character lowercase hex strings, independent of Hall Ticket secrets. Reuse the connected Results credentials. The production runtime supplies NODE_ENV=production. Leave the LOCAL_PUBLICATION and DEMO_PUBLICATION testing settings unset in production.

## One-time standalone Results Script Properties

Keep the existing deployed Results Apps Script source. Its final-mode contract already reads all three result fields on every selected-result request.

| Property | Permanent published value |
| --- | --- |
| MAHAVIRAA_RESULTS_PUBLICATION | off during preparation, final on publication day |
| MAHAVIRAA_RESULTS_DATASET | mahaviraa |
| MAHAVIRAA_RESULTS_SIGNING_SECRET | Same existing Results signing secret as website |
| MAHAVIRAA_RESULTS_SPREADSHEET_ID | Existing Hall Ticket spreadsheet ID |
| MAHAVIRAA_RESULTS_SHEET_TAB | Mahaviraa Hall Ticket |
| MAHAVIRAA_RESULTS_HEADER_MAP | Exact JSON below |
| MAHAVIRAA_RESULTS_STANDARD_KIND | Retain the working current or admission setting |
| MAHAVIRAA_RESULTS_VALUE_MAP | Retain the working standard and medium dictionaries |

```json
{"StudentName":{"column":"B","header":"StudentName"},"AdmissionStandard":{"column":"C","header":"Standard"},"Medium":{"column":"D","header":"Medium"},"SeatNo":{"column":"I","header":"SeatNo"},"Marks":{"column":"P","header":"Marks"},"ScholarshipPercentage":{"column":"Q","header":"Scholarship PR"},"Rank":{"column":"R","header":"Rank"}}
```

Retain the existing signed /exec deployment URL, execution identity and read-only Sheets integration. Apply the one-time Code.gs deployment update above before deploying the updated website.

## Configure Vercel once

In the existing Vercel project's Settings, Environment Variables, set the website values above for Production. Use the existing independent Results secrets and the approved exact HTTPS origin. Apply them through one authorized production deployment of this implementation. Keep the standalone Results property off throughout preparation.

Verify the homepage shows Results Coming Soon, no active Results search or Check Result CTA, and /api/results/status returns open false. Hall Ticket, Answer Keys and Preparation Kit continue following their own settings.

On publication day, from the authorized office Google account on your personal laptop, open Project Settings in the standalone Results project and change only MAHAVIRAA_RESULTS_PUBLICATION from off to final. Save the Script Property. Future signed requests read the new property without changing the deployment version, application source or Vercel environment. Switch it back to off to withdraw.

Changing this remote property to provisional while the website stays final leaves the interface unavailable because the contracts do not match. Use off and final for the permanent workflow.

## Permanent operation

After publication, keep both settings at final throughout provisional and final artwork use. Final is the existing wire-contract name for reading all supplied result fields. Student-facing headings say Result and Check Result. The artwork supplies the printed provisional or final branding.

- Marks from 0 through 100 are valid. AB is absent, blank marks are pending, and invalid marks require office review. These latter statuses contain no score fields or score PNG.
- Scholarship accepts plain numeric or percentage values from 0 through 100. For example, 25 and 25% display as 25%, and 25.5 displays as 25.5%.
- Rank accepts a positive safe integer.
- Missing or invalid scholarship and rank independently display To Be Declared. Each valid entered value is visible immediately on subsequent authorized selection, including while the template says Provisional.
- Corrections and removals are read afresh on each View Result selection. Scholarship and rank are never calculated.

Only enter values ready for students to see. Previously displayed or downloaded images are snapshots. Select View Result again to refresh spreadsheet data.

## Replace artwork

1. Replace only public/results/result.png with the approved blank 1414 × 2000 PNG. Preserve the white panel geometry in lib/results/artwork.mjs. Use the supplied marketing artwork for the desired printed provisional or final label.
2. Check locally with `node scripts/results-artwork-check.mjs final`. Require available status and the expected dimensions. The current known Genius reference correctly reports unapproved for official use.
3. Include the replacement file in the next authorized website build/deployment. This asset deployment is necessary for a host to receive the new image. Keep the existing application source, website settings and Script Properties.
4. Select View Result again. The server reads the deployed file and computes its SHA-256 revision internally. Authorized image delivery and the public template use no-store. The client verifies the revision before rendering. If replacement happens between selection and image retrieval, reselect the result to receive the new revision.

Preview, full-size view and download share one native-resolution generated PNG. The original upper/lower artwork pixels are preserved. There is no manual artwork approval hash or version setting.

## Withdrawal

For preparation or withdrawal, change only the standalone Results Script Property to off. Reopening uses final again. Keep the Vercel website setting final. The website off setting remains an additional emergency stop that requires applying an environment change through the hosting release process.

## Cache and failure behavior

The signed publicationStatus operation returns only the dataset envelope and publication state. It authenticates the HMAC, timestamp, nonce and dataset, and reads no spreadsheet fields. A signed header health check remains separate.

Each server process caches validated publication metadata for 15 seconds and coalesces concurrent checks. Configuration and credentials identify separate entries. Failed or invalid checks close Results and are cached for 5 seconds. One bounded 8-second request budget covers the signed POST, Google redirect and response body. Expired successful status is never used as a fallback during an outage.

Fresh page loads and API status reflect a switch after at most the remaining 15-second metadata cache interval plus request time. Already-open visible pages poll the existing exam-state endpoint at most every 30 seconds, so opening or withdrawal normally reaches an open page within about 45 seconds plus request time. Hidden pages refresh when visible. New search and selected-result requests also retain the direct Apps Script publication gate, which blocks them immediately once the remote off property is read.

CAPTCHA, reset and authorized artwork requests use the same bounded publication cache, so they may remain permitted for up to 15 seconds after remote withdrawal. Artwork delivery contains the blank template, and still requires the selected grant. The static blank result.png remains a public asset. Already retrieved student data and generated/downloaded PNGs cannot be revoked. Requests already past a remote gate may finish. A confirmed remote off hides the form and active CTAs; failure or invalid status shows temporarily unavailable and hides the form.

## Verification

The regression suite uses fictional records and templates. It tests signed metadata without any sheet reads, opening, withdrawal, failure, invalid responses, cache expiry, concurrent request coalescing and all API gates. Existing tests hold published settings fixed while adding, correcting and clearing spreadsheet values and replacing result.png. They verify new artwork revisions, rejection of old revisions, no-store delivery and absent/pending/invalid handling.

Local tests verify the deployed-file behavior through a temporary fixture directory. Actual hosting asset replacement still requires a future authorized deployment.
