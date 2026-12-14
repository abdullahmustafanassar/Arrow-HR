# Arrow HR Enterprise foundation

An isolated working vertical slice, not an upgrade to the hosted pilot and not a production HR service. It uses fictional employees and no payment, email, attendance location, or actual payroll data.

## Run the review build
Requires Node 24 or later.

```sh
npm ci
npm test
npm start
```

Open **http://127.0.0.1:3100**. The synthetic preview is loopback-only, with an in-memory PostgreSQL database (PGlite). The role chooser is test tooling, not sign-in; changing a role is deliberately allowed here. Do not proxy this server to the internet or connect it to real records. Restarting resets data.

1. As **Employee**, create a leave request.
2. Switch to **Line manager**. Approve it and open its history.
3. Switch to **Group HR**. Give the second approval; the two decisions remain distinct.
4. Switch to **Separate company · HR**. Atlas people and requests are absent.
5. As Group HR, filter the 10,000 generated staff records by name / legal entity and page results. Counts are explicitly page/inbox counts, not company KPIs.
6. Switch the interface to Arabic RTL or light mode. Directory names, role titles, and company names are stored data, not auto-translated. API errors still return English in this slice.

The application role can append but not update/delete audit events. Keep this distinct from a tamper-evident long-term archive, i.e. privileged infrastructure operators are not covered by application privileges. Row-level security enforces tenant boundaries in the database; the service separately limits manager/employee scope. The preview covers whole-day approval routing, not holiday calculation, leave accrual, statutory leave, attachments, delegated approvals or staffing conflict checks.

## Managed PostgreSQL path
`schema.sql` is an initial migration for a new isolated database, not a pilot data migration. The provisioner applies it once as the migration owner with role creation permissions; the managed service must allow creating the non-login `arrow_app` role. Create a separate non-owner login (no BYPASSRLS, no superuser, no write access to schema) and grant membership in `arrow_app`. Use `postgres.mjs` only behind verified auth and network boundaries, with certificate validation and managed secret injection. Tenant context is derived from server-side session membership, set transaction-locally, and never taken from an HTTP header in production. The production connection adapter is supplied but not deployed. The acceptance suite runs against PGlite; concurrent connection, pooling, backup and recovery rehearsals on the target managed database are separate release gates.

See [ENTERPRISE-BLUEPRINT.md](ENTERPRISE-BLUEPRINT.md) for the benchmark, complete module scope and readiness gates.

## Employee journeys
Group HR can assign an onboarding and an offboarding checklist to employees with a line manager. The checklist assigns one action each to the employee, the manager and the HR assigner. A journey and its completion history can be read by those participants and Group HR. Only a task's assigned owner can complete it. Duplicate task completion and duplicate journey assignment are rejected. These are checklists: they do not automatically revoke accounts, handle payroll, or collect employment documents. Templates are built in, not editable; recurring assignments and broad delegation are not included.

The default demo still resets at restart. For an isolated, persistent local synthetic preview use `ARROW_HR_PREVIEW_DB=/absolute/path/to/new-local-demo-db npm start`; use a private writable location, never the production database. When preparing isolated managed PostgreSQL staging, run `lifecycle.sql` after `schema.sql` under the migration role. Enterprise identity is still required before exposing a deployed service.

### Performance review walkthrough (synthetic use only)

In the enterprise preview, switch to Group HR and use **Performance & growth**. Search by name (e.g. Noura), then assign a named review cycle with a goal. As Employee, update progress and submit a reflection. As Line manager, record feedback and an optional development action. As Employee, close that action. Open Audit history to check role handoffs. Existing pilot and landing are unchanged. This is a single-goal, individually assigned review workflow, not configurable 360 feedback or live HR data.

Apply `talent.sql` after the foundation and lifecycle migrations for a new reviewed PostgreSQL environment; the local preview migrates its own fictional database. See [all 12 module acceptance criteria](HR-MODULE-ACCEPTANCE.md).

### Connecting a dedicated PostgreSQL instance

The existing live pilot's Cloudflare SQLite storage is not this enterprise database. Do not point these scripts at it or host the role-picker preview on the public internet.

1. Provision a separate database (e.g. `arrow_hr_enterprise_staging`) on a dedicated PostgreSQL instance. The migration creates cluster role `arrow_app`; do not share this cluster with an unrelated application using the same role. Use a migration account allowed to create roles and schema objects; the runtime account must not be the migration account or own any of the tables.
2. Inject `ARROW_HR_DATABASE_NAME` and `ARROW_HR_MIGRATION_URL` out of band, then run `node migrate.mjs`. The URL needs a role, host and database; omit query options such as `sslmode`. TLS uses certificate verification; inject a provider CA via `ARROW_HR_DB_CA` only when necessary. The runner locks the database, checks checksums, refuses non-empty unmanaged databases, and never installs fictional fixtures.
3. Provision a distinct login without superuser, creation or row-security bypass privileges in the secret manager and grant only membership in `arrow_app`. Supply its verified-TLS connection options (from `databaseOptions`) to the `connectPostgres` server adapter. Never give web code the migration credential. Verify role and tenant contexts on real connections before introducing records; use backups and test restoration before rollout.
4. Do not expose the enterprise service until it uses real tenant-bound authentication rather than the local synthetic actor picker. No actual personnel, payroll or benefit information belongs in staging.
