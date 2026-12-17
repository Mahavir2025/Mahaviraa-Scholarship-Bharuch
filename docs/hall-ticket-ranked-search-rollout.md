# Hall Ticket ranked search rollout

The local app uses the signed `searchRanked` operation for name searches. Apps Script filters and ranks eligible records before returning at most 10. The existing `search` operation still handles exact seat searches and supports the currently deployed website. Until Apps Script is updated, the local app falls back to the previous unfiltered name search. Filters report that they are unavailable against that version.

## Update the existing Apps Script deployment when approved

1. Open the standalone **Mahaviraa Hall Ticket API** project. In **Deploy → Manage deployments**, identify the active web app backing the existing `/exec` endpoint and record its current version for rollback. Confirm the office’s public lookup approval covers returning up to ten ranked results.
2. In the Apps Script editor, replace **Code.gs** and **Students.gs** with the matching files from [integrations/google-apps-script](../integrations/google-apps-script). Save both files together. Keep the existing manifest, Sheets service, read-only scope, script properties, signing secret, spreadsheet mappings, and release setting.
3. In **Deploy → Manage deployments**, select the existing web app, click **Edit**, choose **New version**, and deploy that version. Retain the current execution identity (**Me**) and current signed-out access setting (**Anyone**). Editing the existing deployment preserves the `/exec` URL. [Google Apps Script deployment instructions](https://developers.google.com/apps-script/concepts/deployments#edit_a_versioned_deployment)
4. From the repo root run `node --env-file=.env.local integrations/google-apps-script/health.mjs`. Confirm the expected dataset, headers, aggregate counts, and release state. With the same endpoint, smoke test the current website and then the local app using office-approved test records. Check a broad name, both filters, an exact seat, the PDF preview, the same-tab Drive link, and the download. Leave Drive sharing as configured.
5. To roll back, edit the same deployment, select the recorded previous version, and deploy it. Repeat the aggregate health check and confirm the previous lookup works.

The preview embeds the Drive viewer for the authorized file. If the viewer is blank or asks for access, **Open in Google Drive** opens the same authorized file in the current tab. Both views use the existing Drive permissions. Confirm embedding with an approved PDF on the intended browsers before relying on the embedded view for exam day.
