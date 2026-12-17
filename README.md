# Mahaviraa Scholarship Bharuch

Independent Next.js App Router / TypeScript starter. No modifications to Genius 360. Uses pinned versions from the existing project's reported stack; package availability/build must be verified on the local machine.

## Run in PowerShell

```powershell
npm install
$env:MAHAVIRAA_HALL_TICKET_MODE = 'mock'
$env:MAHAVIRAA_DEMO = 'true'
npm run dev -- --hostname 127.0.0.1 --port 3001
```
Open http://127.0.0.1:3001 and use **Download Hall Ticket**. Enter `Mira` for multiple matches, `00A103` for a seat-only search, or `Aarav` with `00A103` for a combined search. Complete the simulated verification and select a fictional registration. The preview labels the sample and disables the official PDF action. The mock API requires both development mode and `MAHAVIRAA_DEMO=true`.

Run `npm test` for the fixture and API workflow tests, and `npm run build` for the production build. See the [Phase 03B Hall Ticket guide](docs/phase-03b-production-setup.md) for the search contract, fictional sheet and production mapping.

## Hall Ticket backend setup

Use the [Phase 05B.2 release runbook](docs/phase-05b2-hall-ticket-release.md) for the built-in CAPTCHA, opt-in publication policy and Vercel deployment.

The [Phase 03B production setup guide](docs/phase-03b-production-setup.md) documents the independent Apps Script source, synthetic integration tests, field mapping, private health check and release steps.
