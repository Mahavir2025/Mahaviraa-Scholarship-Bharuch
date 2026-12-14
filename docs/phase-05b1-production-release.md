# Phase 05B.1 — Informational release preflight

**GO for an informational deployment on the generated Vercel URL after repository and deployment approval. Hold the custom-domain move until Genius 360 continuity and apex DNS/TLS are confirmed.** Hall Ticket remains Coming Soon. Answer Keys and clarification remain closed.

## Verified release candidate

- An independent local Git repository on `main` in `D:\nyalkaran\mahaviraa-scholarship-bharuch` has 100 files staged and has no remote or commits. The initial contents include application code, the lockfile, existing public assets, tests and synthetic fixtures, Apps Script source, configuration examples and technical documentation. Phase screenshots and other local artifacts are ignored.
- The source review covered the full proposed index. No credentials, private spreadsheet IDs or real student records were found. The CSV and mock records are fictional. The environment example contains empty values and safe defaults. The approved Preparation Kit destination is public.
- A clean lockfile install and Next.js 16.5.1 production build passed on Node 26.13.1. Standalone TypeScript, ESLint, all 66 automated tests and both unstaged and staged Git whitespace checks passed. The desktop and mobile production smoke tested the header, hero and footer links, mobile menu, Hall Ticket and Answer Keys navigation, and initial server/client markup. There were no browser warnings, errors or hydration mismatches.
- All three kit links used the exact approved Google Drive folder, opened a new tab with `noopener noreferrer` and required no student verification. An anonymous HTTP request reached the folder viewer with status 200. Individual files and file-level permissions were outside the check. [Official Preparation Kit](https://drive.google.com/drive/folders/1arLiW1lOlkOO6r-VTudRQ97xh9ktB_3d)
- The default runtime, a production runtime started with mock flags, and an incomplete-live fixture returned 503 for all 12 Hall Ticket verification, search, ticket and PDF checks. The responses were private and `no-store`, with no session cookie. The live application wiring has no deployed access policy, trusted caller identity or durable store. Metadata checks passed for the exact `www` host, the apex and a generated-host fixture.

## GitHub and Vercel after approval

GitHub returned 404 for `Mahavir2025/mahaviraa-scholarship-bharuch` both anonymously and through the connected account. This rules out a visible public repo. A private repository outside the connected account’s access remains possible. The connected GitHub login was `KARAN9846`. Confirm the intended namespace using a session authorized for `Mahavir2025` before creating a private, empty repository. If the repository exists with history, inspect that history before reconciling branches. [GitHub repository lookup](https://docs.github.com/en/rest/repos/repos#get-a-repository) · [GitHub CLI repository creation](https://cli.github.com/manual/gh_repo_create)

```powershell
Set-Location -LiteralPath 'D:\nyalkaran\mahaviraa-scholarship-bharuch'
gh auth status
gh repo view Mahavir2025/mahaviraa-scholarship-bharuch
```

Only if an authorized account confirms the repository is absent and approves creation, run `gh repo create Mahavir2025/mahaviraa-scholarship-bharuch --private`. Once the owner approves the initial commit and push to the empty repository, run the commands below. The command-scoped Git override is limited to the repository prepared by the Windows sandbox account.

```powershell
$releaseRepo = 'D:/nyalkaran/mahaviraa-scholarship-bharuch'
git -c "safe.directory=$releaseRepo" diff --cached --check
git -c "safe.directory=$releaseRepo" diff --cached --name-only
git -c "safe.directory=$releaseRepo" commit -m "feat: launch Mahaviraa Scholarship Exam 2027-28 website"
git -c "safe.directory=$releaseRepo" remote add origin https://github.com/Mahavir2025/mahaviraa-scholarship-bharuch.git
git -c "safe.directory=$releaseRepo" push -u origin main
```

In the official Vercel scope, open **Add New → Project**, select the new repository and import it as `mahaviraa-scholarship-bharuch`. Select **Next.js**, leave Root Directory at the repository root, set the Production Branch to `main`, and use Node.js 26.x and the checked-in `package-lock.json`. Leave the framework build and output settings at their Next.js defaults. The private-repo commit author must have the necessary access on the Vercel scope. Verify the generated production URL before assigning any custom domain. [Vercel Git imports](https://vercel.com/docs/git#deploying-a-git-repository) · [Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

**Minimum environment for the informational deployment.** Zero custom environment variables. An empty `MAHAVIRAA_PREPARATION_KIT_CONFIG` uses the approved folder. Leave `MAHAVIRAA_ANSWER_KEYS_CONFIG` and `MAHAVIRAA_EXAM_LIFECYCLE_CONFIG` unset. The documented explicit Hall Ticket off values are `MAHAVIRAA_HALL_TICKET_MODE=off`, `MAHAVIRAA_DEMO=false`, and `MAHAVIRAA_LIVE_PDF_RELEASE=false`. Google Sheets, Apps Script, signing, Turnstile and production student records are unnecessary for this launch. The separate Apps Script release switch `MAHAVIRAA_RELEASE_ENABLED` stays off.

For public indexing on the final domain, set `MAHAVIRAA_PUBLIC_ORIGIN=https://www.mahavirclasses.in` with no trailing slash and `MAHAVIRAA_INDEX_PUBLIC_SITE=true` in **Production** when the owner wants indexing. The canonical tag, sharing image and sitemap require the exact configured host. Generated URLs and previews serve `noindex, nofollow` and have no canonical or populated sitemap. Verify the generated site in an anonymous desktop and mobile browser before the domain move. Preview access controls can remain enabled. [Vercel environment scopes](https://vercel.com/docs/environment-variables) · [Vercel deployment protection](https://vercel.com/docs/deployment-protection)

## Domain move and rollback

The live `www` serves Genius 360. Its official GitHub repository lists the [Genius 360 Vercel URL](https://genius-360-bharuch-tan.vercel.app/), which returned HTTP 200 with the Genius 360 post-exam experience. `genius360.mahavirclasses.in` did not resolve. The apex served a Hostinger parking page over HTTP and failed TLS over HTTPS, so a working apex-to-www redirect was not observed. [Official Genius 360 repository](https://github.com/Mahavir2025/genius-360-bharuch) · [Current www site](https://www.mahavirclasses.in/)

1. In Vercel, record the existing Genius 360 project, production deployment, domain assignments and redirects. Record the apex web DNS records separately. Test the Genius 360 resources and any authorized post-exam links on its Vercel URL. Verify the destination’s deployment protection, project environment, absolute redirects and any CAPTCHA hostname allowlist in the owner’s dashboards. The checked-in Genius 360 site has its own Hall Ticket service environment and no Turnstile widget was observed on the public homepages. Dashboard settings were unavailable. [Cloudflare hostname management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/)
2. Retain that Vercel URL, or add and test `genius360.mahavirclasses.in` on Genius 360 in a separately approved change. Old `/#answer-key` bookmarks can now reach the Mahaviraa Answer Keys section once www moves. The browser fragment is absent from the server request, so an ordinary redirect cannot distinguish the old bookmark from a homepage visit. For owner approval, the proposed compact footer label is **Genius 360 exam resources**, pointing to the verified Genius 360 Vercel homepage or the validated branded subdomain.
3. After the generated Mahaviraa production URL passes and the owner approves the move, open **Mahaviraa → Settings → Domains**, add `www.mahavirclasses.in` to Production and confirm **Move Domain** from Genius 360. Review the source, destination and any accompanying aliases before confirming. Retain the existing `www` DNS if Vercel reports it valid. Add or move `mahavirclasses.in` in the same scope and configure its permanent HTTPS redirect to `https://www.mahavirclasses.in`. If the apex is still parked, apply only the web DNS record Vercel shows after DNS approval and wait for certificate issuance. Preserve unrelated records. Verify HTTPS and redirects on both hosts, the kit links, closed student services, expected indexing and continued access to Genius 360. [Vercel project-domain reassignment](https://vercel.com/docs/domains/working-with-domains/transfer-your-domain#transferring-domains-between-projects) · [Vercel domain redirects](https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting)
4. **Rollback.** In the original Genius 360 project, add `www.mahavirclasses.in` to its prior Production target and use **Move Domain** to move it back without first deleting the Mahaviraa assignment. Restore the recorded apex project, redirect and web DNS values if they changed. Retest www, apex behaviour and Genius 360 resources. Keep the Mahaviraa generated URL for diagnosis.

Remaining approvals cover the GitHub repository, commit and push, the Vercel deployment and any later hostname change. The apex DNS and TLS issue applies to the custom-domain cutover. The local preflight left external services and the current domain assignments unchanged.
