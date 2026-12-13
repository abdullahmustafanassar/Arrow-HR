# Arrow HR · local pilot

Arrow HR includes a public Arrow-branded product site and a separate authenticated dashboard. The pilot is designed for fictional sample data. It is not a production payroll service, a legal compliance package, or a billing system.

## Start
Install Node.js 24 or newer. There are no project dependencies to install. In this folder:

```sh
ARROW_HR_DEMO=1 npm start
```

On PowerShell: `$env:ARROW_HR_DEMO="1"; npm start`.

Open **http://127.0.0.1:3000/** or **http://127.0.0.1:3000/portal/**. For the sample workspace, sign in with `demo@arrowhr.example` and `ArrowHR-Demo!2026`. You can also create a separate local trial workspace from the landing page. Use fictional emails and employee records. The database is stored in .data/arrow-hr.sqlite by default. Reset by choosing a new database file or deliberately deleting the old one while the service is stopped. Run `npm test` to exercise the pilot with a temporary isolated database.

## Review
- Public pages: `/`, `/ar/`; portal: `/portal/`, `/portal/ar/`.
- Use the two language/theme controls. The first release is designed for English and Arabic RTL; sample records retain their original language.
- Try adding an employee, submitting and approving leave, completing a check-in and check-out, and preparing a salary estimate. Payroll entries do not issue money or file taxes. Browser/device enrollment is not hardware attestation.
- Open the gallery on the landing page to see screens using fictional data. See **PRODUCT.md** for benchmarking, policy architecture, security controls, launch pricing and production deployment gates.

## Hosting status
This bundle is a local SQLite pilot. Do not put this version on a public Vercel function with filesystem storage. The requested host `hr.arrowsolutions-eg.com` is a future deployment target; it is not configured by running the pilot. Keep demo credentials out of any production service and do not store real employee information in this release.

## Pilot scope versus production
Employee records, settings, attendance punches, browser approvals, leave requests, pay estimates and administrative records are backed by SQLite. The academy, lifecycle, projects, skills and events screens support basic record management; they are not yet a full learning platform, applicant-tracking system, task suite or personnel document vault. Vacation views show approved leave and the workspace's allowance, not a fully accrued statutory balance. Worksite verification is a browser/GPS check with an exception workflow, not identity verification or hardware attestation.

## Hosted pilot on Cloudflare
`cloudflare.mjs` and `wrangler.jsonc` provide a separate Workers entry point with static assets and an isolated SQLite Durable Object. The local Node command and database remain independent. The hosted portal is invitation-only; create one-time cryptographically random codes and configure their SHA-256 digests (comma-separated) in the Worker secret `HR_PILOT_INVITE_HASHES`. Never commit the codes or secrets file. Keep the claim/preview account separate from the permanent Arrow Cloudflare account. Only use fictional records in this hosted pilot; production payroll and subscriptions remain disabled.

Deploy first without a custom route. Verify HTTPS, assets, anonymous API denial and a synthetic signup, write, and read. Then add a Worker custom domain for `hr.arrowsolutions-eg.com` in the existing Arrow zone, leaving apex, www and mail untouched. Recheck the custom host before giving access to an invited tester; disable the preview hostname on the permanent deployment if it is unnecessary.
