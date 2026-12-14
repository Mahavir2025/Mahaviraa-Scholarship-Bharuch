# Phase 04A — Official Answer Keys

The home page serves the Mahaviraa Scholarship Exam 2027–28 resource centre at `/#answer-keys`. Existing bookmarks at `/#answer-key` still land at the section. The examination date displayed before publication is Sunday, 20 December 2026. The live configuration ships with answer keys and clarification submissions closed.

## Architecture

`AnswerKeysSection` is a Server Component on the existing dynamically rendered home page. It reads `MAHAVIRAA_ANSWER_KEYS_CONFIG` at request time and renders a public view assembled by `resolveAnswerKeys`. Its scoped stylesheet adapts the listing to the width available beside or below Hall Ticket. Both navigation links retain their approved appearance and reference the current publication status for assistive technology. [Next.js runtime environment variables](https://nextjs.org/docs/app/guides/environment-variables#runtime-environment-variables)

The resolver requires explicit approval at the catalogue and resource levels. It validates approved destinations, returns only the fields used for display, and omits unpublished destinations before Next.js renders HTML or React Server Component payloads. The clarification form has its own approval switch. Hall Ticket verifies and releases records under its existing policy.

## Resource configuration

Set `MAHAVIRAA_ANSWER_KEYS_CONFIG` to one JSON object in the **server** runtime environment. An empty or missing value is the current configuration. This example describes the fields with the switches closed and the URLs empty.

```json
{
  "catalogue": {
    "enabled": false,
    "resources": [
      {
        "kind": "pdf",
        "title": "Standard 11 Science answer key",
        "standard": "Standard 11",
        "transition": "Standard 10 to 11",
        "stream": "Science",
        "medium": "English",
        "board": "CBSE",
        "paper": "Set A",
        "url": "",
        "published": false
      }
    ]
  },
  "clarification": { "enabled": false, "url": "" }
}
```

- **One shared folder.** Supply a single `drive-folder` item pointing to the office’s shared Google Drive folder. Look for a Drive share link whose path contains `/drive/folders/`. The action opens the folder in a new tab.
- **Individual PDFs.** Use `pdf` for each approved Drive file. A `/file/d/<id>/view` or `/file/d/<id>/preview` link opens the viewer in a new tab. A Drive `/uc?export=download&id=<id>` link gets the download action. Verify that the file is a PDF and that it downloads when using the latter format. Google may display its own access or file confirmation screen.
- **Identification.** Give each entry a distinguishable `title`. Add relevant plain-text standard, current-to-admission transition, stream, medium, board and paper fields. The listing follows the order in the configuration. Keep labels short and put destinations in `url`.
- **Publication metadata.** Optionally set `publishedAt` to the confirmed timestamp in ISO 8601 format with seconds optional and an explicit UTC offset or `Z`. The site displays it in IST on the published resource. Omit it when unconfirmed. The manual switches control release and the timestamp records publication.
- **Clarification.** Supply the official Google Forms responder URL with a path ending in `/viewform`, or its `forms.gle` share link. Set `clarification.enabled` to the JSON boolean `true` only after the office opens submissions. The form opens in a new tab. Unavailable forms are described in text and have no action.

The validator accepts recognized HTTPS Google Drive and Google Forms formats, with known sharing parameters where applicable. It checks URL structure locally. File contents, sharing permissions and form acceptance must be checked by the office. Links with unexpected query parameters, prefilled form data or other hosts are withheld. To support another provider, review the exact destination formats before adding them to the allowlist.

## Publication and withdrawal

| State | Trigger and visitor experience |
| --- | --- |
| Unreleased | The catalogue switch is absent or off, or every validly configured row is pending. The section gives the exam date and identifies unpublished categories. |
| Released | The catalogue switch is on and every configured row is explicitly published with a valid title, type and destination. |
| Partially released | At least one row has an approved link while others are pending or unavailable. Each row communicates its own status. |
| Temporarily unavailable | The enabled catalogue has no valid approved destinations because configuration is missing or invalid. The section asks visitors to check back. |

1. Confirm the document grouping, the correct files and the release approval with the exam office. For a shared folder, inspect every publicly accessible file inside it. For either format, open the destination in a signed-out browser to verify permissions and displayed content.
2. Add the office-approved destinations to the production server environment. Set `published: true` only on approved entries, then set `catalogue.enabled: true` as part of the same configuration update. Turn on the clarification switch separately when instructed.
3. Apply the environment update using the hosting platform’s runtime or restart process. Verify the home page in a fresh session and check that it shows only the expected links. Purge any intermediary cache if the hosting environment overrides the page’s no-store response.
4. To withdraw a row, set `published: false` or remove its entry. To close the whole catalogue, set `catalogue.enabled: false`. To close clarification, set `clarification.enabled: false`. Apply the runtime update and verify the home page from a fresh context.

Withdrawal removes a link from new website responses. Anyone with a previously shared URL or a downloaded copy may still have access. Revoke or restrict the Drive share at the provider if access must end. A shared folder can reveal any accessible file inside it, including files added after publication. Close response collection in Google Forms if previously shared links should stop accepting submissions.

## Office inputs and Phase 04B

The office still needs to confirm the final categories, file or folder URLs, Drive permissions, clarification URL and opening approval. Confirm the official publication date and time, exam end time and result date before any automated lifecycle or result messaging is introduced. Confirm a clarification closing time if the office plans to enforce one.

Phase 04B can supply a confirmed server-side lifecycle decision to the resolver and retain explicit resource approval, independent clarification approval and URL validation. The optional timestamp is ready for publication history. The website currently has no timer or lifecycle-based publishing. Phase 04A is ready for office review, and automatic publication depends on the missing timing and release policy.

## Verification and screenshots

The synthetic fixtures in `tests/fixtures/answer-keys.mjs` include disabled publication with configured URLs, a single folder, separate PDFs, partial release, invalid and missing URLs, and clarification opened independently. They use synthetic identifiers. Use `npm test` to run the release and destination tests. For browser inspection, apply a fixture only to a loopback server environment and keep the browser offline from the external destinations. This PowerShell example starts one isolated production-build fixture after `npm run build`.

```powershell
@'
import { spawn } from 'node:child_process';
import { examples } from './tests/fixtures/answer-keys.mjs';
spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3142'], {
  env: { ...process.env, MAHAVIRAA_ANSWER_KEYS_CONFIG: JSON.stringify(examples.multiple) },
  stdio: 'inherit',
  windowsHide: true,
});
'@ | node --input-type=module
```

- Current unreleased layout on [desktop](../artifacts/phase-04a/01-unreleased-desktop.png), [tablet](../artifacts/phase-04a/02-unreleased-tablet.png), and [mobile](../artifacts/phase-04a/03-unreleased-mobile.png).
- Synthetic [single folder on tablet](../artifacts/phase-04a/04-released-folder-tablet.png), and [individual PDFs on desktop](../artifacts/phase-04a/05-released-pdfs-desktop.png) and [mobile](../artifacts/phase-04a/06-released-pdfs-mobile.png).
- Synthetic [partial release](../artifacts/phase-04a/07-partial-mobile.png), [temporary unavailability](../artifacts/phase-04a/08-unavailable-mobile.png), and [independent clarification](../artifacts/phase-04a/09-clarification-tablet.png).

### Verification results

- Next.js 16.4.0 production build, standalone TypeScript and scoped ESLint passed. All 45 automated tests passed, including the 33 existing tests and 12 new publication tests.
- Fresh headless Chrome passed 144 state and viewport combinations. All nine configurations were checked at 320, 360, 375, 390, 430, 540, 768, 820, 1024, 1280, 1440 and 1920px and at four short or landscape sizes. Desktop, hero, mobile-menu and legacy anchor navigation cleared the sticky header. Published resource actions had visible keyboard focus and at least 44px of height. Eight scoped axe passes reported zero WCAG 2.1 A or AA violations.
- Real unpublished, released, partial and development pages had identical answer-key markup before and after hydration. Browser checks reported zero unexpected console warnings or errors. HTML and React Server Component responses exposed only approved destinations across all nine configurations. Production browser assets contained no fixture identifiers or unpublished URLs.
- The default production build displayed the unpublished catalogue and closed clarification status. Mock Hall Ticket verification, search, ticket and PDF endpoints rejected production requests with HTTP 503. The local Hall Ticket workflow passed on desktop and mobile. At 1440 and 390px, the navbar, hero and eligibility screenshots and the Hall Ticket registration, verification, student selection and preview areas matched the approved screenshots pixel for pixel.
- Release fixtures ran locally with external resource requests blocked. The office will verify official Drive permissions, PDF contents and form acceptance once it provides the final destinations.

## Modified files

- `.env.example` documents the empty server-only configuration key.
- `app/page.tsx` renders the resource centre beside Hall Ticket and updates the shared services introduction.
- `components/SiteHeader.tsx` and `components/ScholarshipHero.tsx` point to the canonical anchor and announce its status.
- `components/answer-keys/AnswerKeysSection.tsx` and `components/answer-keys/answer-keys.module.css` implement the section and responsive layout.
- `lib/exam.ts` shares the existing confirmed examination date with the hero.
- `lib/server/answer-keys.mjs`, `lib/server/answer-keys.d.mts` and `lib/server/answer-key-destinations.mjs` resolve the public view and validate destinations.
- `tests/answer-keys.test.mjs` and `tests/fixtures/answer-keys.mjs` cover release decisions with synthetic data.
- `docs/phase-04a-answer-keys.md` and `artifacts/phase-04a/*.png` record the configuration, verification and screenshots.
