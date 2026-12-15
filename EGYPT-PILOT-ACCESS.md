# Egypt access and lifecycle pilot

Scope: synthetic review only. The fixture pair is not verified company identity, a production account directory, or approval to run payroll.

## Run
- With Node 24+, run `npm test` for all access, lifecycle handoff, and backend checks.
- For a visual review, start `ARROW_HR_DB=:memory: ARROW_HR_DEMO=1 ARROW_HR_WORKSPACE_SWITCH_FIXTURE=1 ARROW_HR_BIND=127.0.0.1 npm start`. Review `/portal/` and `/portal/ar/` locally. See [the workspace review guide](WORKSPACE-ACCESS.md) for fictional sign-in and invite steps. This is deliberately not a remotely hosted preview.
- The integrated regression runs against the real local HTTP entry server. It creates a fictional Cairo candidate, hires the candidate to an onboarding checklist, proves both fixture accounts, switches from one company's Admin role to another company's Employee role, rejects cross-company reads and manager changes, and confirms unlink preserves the original company's onboarding work.
- Additional regressions verify department/reporting rules, one-time invitation expiry and revocation, access rollback on account deactivation, and the hosted gateway's refusal to open storage for workspace fixture routes.

## Real-data release gates
1. Review verified identity binding, an invite and recovery procedure, invitation roles, and reauthentication requirements.
2. Verify migration and rollback without dual writers, company-scoped restore, and durable tenant-scoped audit records and retention.
3. Repeat authorization and revocation coverage against an authenticated staging environment with at least two synthetic companies; test representative load and verify the hosted worker still denies fixture routes.
4. Verify secure document release and Egypt statutory payroll separately. No real records, payroll activation, remote deployment, or redirect changes are part of this branch.
