# Egypt pilot synthetic release candidate

This combines #29 (synthetic shadow payroll regression), #30 (acceptance matrix and scoped walkthrough), and #31 (company access, onboarding and fixture unlink) on Cloudflare release `24a305c`. No live deploy, permanent customer data, external email, scanner change, real document uploads, statutory calculation, or money movement. The [12-module matrix](EGYPT-PILOT-ACCEPTANCE.md) distinguishes implemented slices from demos and gaps.

## Verified on this candidate

- `npm test`: 26 tests and backend HTTP smoke passed in one tree.
- Optional Chromium test: 12 signed-in English desktop module routes and the same 12 Arabic routes at 390px, accessed from in-app navigation. Checks role-backed pilot login, the direct anonymous API denial, route, localized heading, no horizontal page overflow and no uncaught page errors. These checks prove navigation, not feature completeness. Run `node test/egypt-pilot-browser.mjs` after installing Playwright and its Chromium in a disposable development environment; alternatives: `ARROW_BROWSER_DRIVER` for a driver module path and `ARROW_CHROMIUM_BIN` for a compatible locally installed binary.
- The actual local entry server remains loopback-only, fictional data in memory; the hosted Worker still denies workspace fixtures before opening production storage. The synthetic switch/link/unlink flows are not exposed on the hosted Worker.

## Protected hosting checklist (not yet deployed)

The previous **Arrow HR Enterprise Preview** Vercel project was inspected: Vercel Authentication was enabled for **All Deployments**; the deployment was Preview, with no alias promotion and a separate `api/hosted.mjs` function backed by disposable synthetic PGlite state. It does not run this Cloudflare/SQLite Portal candidate and cannot be counted as verifying it.

1. Use a separate protected Preview environment only, no main site aliases. Confirm Vercel Authentication for All Deployments (or equivalent identity gate) before uploading a fixture-enabled build. Do not create protection bypasses, guessed tenant IDs or public demo passwords.
2. Adapt the release candidate to a supported Node request/response function or a dedicated separate testing worker. Preserve same-origin session checks and cookies, and apply extra preview access control with a pinned preview origin. Restrict the current workspace fixture to loopback until a separately reviewed hosted preview implementation exists; never bypass the existing release Worker guard.
3. Verify that every storage, secret, queue and external integration is isolated from production. Choose dedicated synthetic session storage or clearly label disposable one-instance behavior and demonstrate the resulting sessions and records survive the required workflow; autoscaled process memory alone cannot guarantee continuity. Do not attach an existing R2 production bucket or outbound mail.
4. Before delivery, verify anonymous denial on the landing, both localizations of the portal, and all private APIs from outside the authorized session. Then run all gated acceptance scenarios from production-equivalent reviewer browsers against the actual protected Preview URL. No real documents, live payroll, custom production DNS, or alias promotion.
5. Record Preview URL, authorized audience, protected build SHA, tested matrix and rollback/disable method. If any gate is unverified, keep this candidate as a draft for local use.
