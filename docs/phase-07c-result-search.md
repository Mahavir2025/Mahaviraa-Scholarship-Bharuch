# Phase 07C — Result search experience

The focused Results page is at `/results`. It uses the Phase 07B endpoints and Hall Ticket search tabs/CAPTCHA component. This document covers the Phase 07C search workflow; [Phase 07D](phase-07d-result-artwork.md) now adds PNG preview/download, confirmed spreadsheet mapping and artwork approval controls. The homepage and actual spreadsheet remain unchanged.

Name search supports ranked partial names and returns at most ten students. Seat search is exact and treats the seat as text, including leading zeros. Search results show name, admission standard, optional medium and seat. A red **View Result** button explicitly selects a returned opaque reference; the browser cannot request an arbitrary student's scores. No optional filters are shown.

The temporary details card handles declared, absent, pending and office-review results, including zero marks and **To Be Declared** for missing scholarship/rank. **Back to Search** restores the existing tab, input and list and returns keyboard focus to the selected row. A new/refined search requires a fresh CAPTCHA. Expired grants require a new search; the frontend never replaces authorization with cached scores.

## Fictional local preview

```powershell
node scripts/results-preview.mjs
```

Open `http://127.0.0.1:3147/results`. Pass a different port as the first argument if needed. The launcher binds to loopback and generates two temporary fixture secrets. It keeps `MAHAVIRAA_RESULTS_PUBLICATION=off`; only the isolated development runtime uses provisional fictional data. It does not write `.env.local` or call Google. Restarting the preview invalidates its grants.

| Fictional seat | Sample behavior |
| --- | --- |
| `000101` | Mira Patel; declared result |
| `000102` | Mira Shah; absent |
| `000103` | કિરણ પટેલ; pending |
| `000104` | Aarav Mehta; office review |
| `000105` | Diya Desai; zero marks with scholarship/rank pending |
| `000301` | Long student name; declared result |

Search `Raj Pat` to see the ten-result cap and refinement message. Enter the actual six-character image code in the manual preview; there is no fixed-answer setting in the app.

The development runtime requires all of:

- `NODE_ENV=development`, `MAHAVIRAA_RESULTS_DEMO=true`, and no `VERCEL` environment marker.
- A matching loopback URL/Host and no foreign forwarding headers.
- Distinct 64-character lowercase hex `MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET` and `MAHAVIRAA_RESULTS_DEMO_SIGNING_SECRET`; the launcher generates these automatically.

Missing/invalid fixture configuration fails closed without falling through to a live service. In production the fixture flag and keys cannot enable Results. Real Results publication remains separately controlled by the Phase 07B settings. Cookies, CAPTCHA keys and grants remain independent of Hall Ticket.

## Validation

```powershell
npm test
npx --no-install tsc --noEmit
npm run build
node tests/results-mobile.mjs
```

The browser script uses an installed Chrome and Node's built-in DevTools/WebSocket support; it adds no dependencies. Set `RESULTS_TEST_CHROME` if Chrome is not at the standard Windows path. It launches its own loopback development server with fictional transport, blocks Google endpoints and captures screenshots in ignored `artifacts/results-mobile/`.

The test process imports `tests/fixtures/results-browser-captcha.mjs` to make the image code reproducible while exercising real CAPTCHA verification. This preload is restricted to the explicit development browser-test process and is never imported by application code or the manual preview.

Mobile checks cover 320px, 390px and 430px widths: horizontal overflow, touch-target height, ranked search, exact seats, explicit selection, Back to Search state/focus, red actions and the details card. Additional checks cover absent/pending/review states, zero marks, no matches, incorrect CAPTCHA and long names. Existing per-process rate/replay limits described in Phase 07B still apply.
