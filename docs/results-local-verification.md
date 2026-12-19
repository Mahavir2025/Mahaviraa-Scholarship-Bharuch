# Local real-data Results verification

The homepage embeds the Results section after the hero when publication is available. The standalone `/results` route uses the same search and result dialog. The real-data launcher uses the existing Results API URL, dataset and independent session/signing secrets from `.env.local`. Keep `MAHAVIRAA_RESULTS_PUBLICATION=off` and `MAHAVIRAA_RESULTS_DEMO=false` in that file.

## Permanent real-data contract

For a later authorized local test, set the standalone Results Script Property MAHAVIRAA_RESULTS_PUBLICATION to final. Keep the website setting in .env.local off and demo false. Start the loopback launcher with the existing credentials.

```powershell
node --env-file=.env.local scripts/results-local.mjs 3148
```

The launcher defaults to the final contract. Open http://127.0.0.1:3148/. The interface says Result and Check Result. Each valid spreadsheet value is displayed independently, and missing scholarship/rank display To Be Declared. The same process supports provisional and final artwork without changing configuration. See [permanent production configuration](results-production.md).

The local stage and origin are process-specific. The launcher binds Next.js to 127.0.0.1 and requires development, the real dataset, website publication off, and the existing independent credentials. The runtime rejects foreign or forwarded requests and disables local mode on hosted or production instances. The temporary Genius image is allowed for local non-official PNG generation; its known content hash remains blocked for official results. Both stages use `public/results/result.png`, with an automatically computed SHA-256 revision.

After testing, stop the launcher and restore the standalone Results Script Property to `off`. Website publication remains off throughout.

## Local regression checks

```powershell
npm test
npx --no-install tsc --noEmit
npm run build
node tests/results-mobile.mjs
node tests/results-mobile.mjs final
node tests/results-mobile.mjs homepage
```

These automated regression commands use isolated fictional fixtures. The real-data launcher uses the connected Results Apps Script.
