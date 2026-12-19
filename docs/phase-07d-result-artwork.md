# Phase 07D — Result PNGs and publication

Production publication remains **off**. The supplied `public/results/result.png` is **temporary Genius 360 reference artwork**, usable for fictional SAMPLE results and explicitly authorized loopback development with NON-OFFICIAL output. The original reference hash remains blocked for official results. See [local real-data verification](results-local-verification.md).

## Confirmed spreadsheet setup

Use the existing spreadsheet and exact tab **`Mahaviraa Hall Ticket`**. The separate Results project must use [mahaviraa-mapping.json](../integrations/google-apps-script-results/mahaviraa-mapping.json), whose `headerMap` is:

| Column | Exact row-1 header | Adapter field |
| --- | --- | --- |
| B | `StudentName` | `StudentName` |
| C | `Standard` | `AdmissionStandard` |
| D | `Medium` | `Medium` |
| I | `SeatNo` | `SeatNo` |
| P | `Marks` | `Marks` |
| Q | `Scholarship PR` | `ScholarshipPercentage` |
| R | `Rank` | `Rank` |

Set Results Script Property `MAHAVIRAA_RESULTS_SHEET_TAB=Mahaviraa Hall Ticket`. Set `MAHAVIRAA_RESULTS_HEADER_MAP` to the file's **headerMap object**, not the entire file. The `mahaviraa` dataset pins the exact tab and columns/headers and validates row 1 before reading student rows. The spreadsheet ID and existing standard/medium value conventions come from the working Hall Ticket configuration. Copy its explicit `MAHAVIRAA_STANDARD_KIND` and `MAHAVIRAA_VALUE_MAP` standard/medium dictionaries into the corresponding Results properties; do not infer current/admission semantics from the `Standard` header alone. See the [integration setup](../integrations/google-apps-script-results/README.md).

Column Q is confirmed to mean **scholarship percentage**. The modal and generated image use the label **Scholarship Percentage**. Plain numeric `25`, `25%`, and `25.5` display as `25%`, `25%`, and `25.5%`. Valid percentages are 0–100. Blank/pending/invalid values display **To Be Declared**. Scholarship and rank are never calculated.

Permanent production publication uses the existing final data contract. It reads marks, scholarship and rank on every authorized lookup, displaying each valid supplied value and To Be Declared independently for blank scholarship/rank. The image supplies printed provisional/final branding. Legacy provisional withholding remains available for compatibility. Absent, pending and office-review responses do not generate score PNGs.

Every authorized selected-result lookup rereads the sheet with `no-store`. No result snapshots or caches are introduced. Spreadsheet corrections appear when the student selects **View Result** again, without source changes or deployment. An already displayed/downloaded PNG is a snapshot of its lookup.

## Shared template path and geometry

Both provisional and final use **`public/results/result.png`**, a **1414 x 2000 PNG** with the same central white panel. No separate final image is required.

Pixel inspection of the supplied reference found the rounded white panel at approximately x=26–1371 and y=745–1254. The PNG matches the original Genius template byte for byte. The renderer reuses its data geometry and clips every overlay to x=65–1332 and y=769–1230. The name row has a left label and divider, the identity strip splits seat and standard, and all three metric cards have equal width and height. Fixed marketing pixels remain identical, including during SAMPLE stamping. Replacement templates must keep this inset white and use the same layout.

The full name uses measured one/two-line fitting and Gujarati grapheme boundaries. Canvas waits for the locally bundled Noto Sans Gujarati font, reused from the Genius worktree together with its SIL Open Font License. Latin text uses available system fonts. Leading zeros remain in the displayed seat number.

The server always reads the shared `result.png`. The publication state controls result data and download filenames. Missing, invalid-dimension or invalid PNG artwork leaves numeric details working with an image-unavailable message in either stage, without breaking the build. The server computes SHA-256 from the image bytes for response revision and replacement detection; no manual artwork-hash environment variable is required.

## Replace artwork without editing source

These are instructions for a **later authorized release**; this phase does not publish anything.

1. Keep the standalone Results Script Property `MAHAVIRAA_RESULTS_PUBLICATION=off` while preparing the release. The permanent Vercel setting is final after the one-time deployment.
2. Replace `public/results/result.png` with the office-approved Mahaviraa PNG. Keep dimensions, white-panel coordinates and filename unchanged. Fixed marketing text must suit both stages; the renderer does not rewrite it.
3. The server calculates and returns the artwork SHA-256 internally. No artwork hash needs to be calculated or added to environment configuration. The known Genius reference image remains permanently blocked for official results. Fictional results are marked SAMPLE and explicitly local real-data results are marked NON-OFFICIAL in the PNG and filename.

4. Check the artwork without opening publication or contacting Google:

   ```powershell
   node --env-file=.env.local scripts/results-artwork-check.mjs provisional
   node --env-file=.env.local scripts/results-artwork-check.mjs final
   ```

   Require `status: available` and correct dimensions. The current Genius reference correctly fails the official check. Run `npm test`, TypeScript, production build and the fictional browser checks below. No separate final image is required.
5. Through a later authorized deployment, release the replacement file. No source or environment changes are needed for artwork replacement. Next's trace explicitly includes Results PNG assets for the server route. If using standalone hosting, include the public folder in the deployment as documented by Next.js.

Artwork is read and SHA-256 hashed on every selected-result lookup and authorized artwork request. Delivery is private/no-store, `/results/result.png` also uses no-store, and the browser checks the returned file against the server revision before drawing. The preview and red **Download Result** button use the **same** 1414 × 2000 PNG blob. Replacing a template changes its revision automatically; there is no manual hash, version string or cached template to update. If a replacement occurs between lookup and download preparation, the old revision is rejected and a new result selection refreshes it.

## Permanent publication and artwork transitions

Use the [one-time production configuration](results-production.md). Vercel stays final, and the standalone Results Script Property off/final remotely controls publication. After opening, keep final through all artwork stages. Replace result.png for printed branding and edit spreadsheet values for results. Blank scholarship and rank independently display To Be Declared. Withdrawal uses the remote off control.

## Fictional rendering checks

```powershell
node scripts/results-preview.mjs 3147 provisional
node scripts/results-preview.mjs 3147 final
```

Open `/results` on the printed loopback origin. The launcher leaves real production publication off. Both previews render the same shared image with the corresponding publication/data rules. Seat `000106` exercises a long Gujarati declared result; `000301` is a long English name. All fixture images are SAMPLE.

```powershell
npm test
npx --no-install tsc --noEmit
npm run build
node tests/results-mobile.mjs
node tests/results-mobile.mjs final
```

Chrome checks run at 320, 360, 390, 430, 768 and 1440px. They verify native PNG dimensions, card geometry, sticky actions, name retention, Gujarati font loading, leading zeros, stage-specific values, SAMPLE, exact downloaded bytes, and zero changed pixels outside the drawing inset. Screenshots and pixel-check reports are saved under ignored `artifacts/results-mobile/` and `artifacts/results-mobile-final/`.
