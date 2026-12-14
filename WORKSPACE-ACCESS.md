# Organisation workspaces and permissions

Each independent customer organisation is a workspace. One organisation may have multiple legal entities; adding a legal entity does not create another customer's workspace. A session binds the account to its workspace on the server. Queries, explicit account changes, audit entries and review cursors use that workspace, not a caller-supplied organisation identifier. Existing workspaces and base roles are unchanged.

| Role or permission | Scope | What is allowed |
|---|---|---|
| Workspace administrator | Own workspace | Account/access configuration, internal HR and estimate workflow under existing checks |
| Manager | Own and current direct reports; separate explicit entity register grants | Routine team approvals; no workspace access administration |
| Employee | Own records and deliberately shared workspace resources | Self-service under the workspace policy |
| Payroll reviewer (optional) | Own workspace only | Read **locked** internal payroll estimates; no drafts, approval, locking, export, payroll execution or employee profiles beyond the base role |
| Access auditor (optional) | Own workspace only | Read account, permission and workspace settings audit events; no confidential HR cases or underlying settings values |

The specialist permissions are attached individually to active, linked accounts. No grants ship by default. A workspace administrator must explicitly confirm a grant or revocation. The change is audited and existing sessions are ended. A base role change or account disable drops specialist grants rather than bringing them back on reactivation. This does not grant global support access, confer legal-entity data access or change any approval routing.

## Many-organisation rollout boundary
- Hosted pilot onboarding is invitation-only. Accounts currently belong to one workspace, and login email is globally unique. Multi-workspace identity switching, scoped HR operator roles, SSO/SCIM and automated commercial onboarding are not yet provided.
- The deployed worker uses a shared Durable Object and logically scoped SQLite. The 24-organisation isolation regression tests concurrent requests and overlapping record IDs; it does not measure production capacity, quotas, restore performance or noisy-neighbour impact.
- For large rollout: add an identity-to-workspace membership registry and explicit session switching, then evaluate routing to a per-workspace store without accepting a workspace assertion from the browser. Before moving any real data, prove parity with synthetic tenants, a tenant-specific restore drill, rollback without dual writers, and mixed-tenant sustained and burst traffic. Keep platform support access separate, time-bounded and audited. Do not migrate existing pilot data as part of enabling the two reviewer permissions.

## Local workspace switching review

Run `ARROW_HR_WORKSPACE_SWITCH_FIXTURE=1 ARROW_HR_DEMO=1 ARROW_HR_DB=:memory: npm start` on loopback. This cannot be enabled in the hosted Worker. It seeds two fictional organisations. Sign in to Harbour Labs with `harbour-admin@example.test` and the local demo password, open Workspaces and explicitly grant the fixture membership. In a different browser profile, sign in as the Northstar demo administrator and switch to Harbour Labs. The linked account there is an employee; no Northstar privilege travels with it. Harbour’s admin can revoke that membership even while Lina is signed in. Each switch retires the previous context without extending its expiry; only the server issues the new context. The login for the fixture destination account is not accepted as a separate identity. Accounts are linked by fixture IDs, not by matching email or names.

This preview tests server-side role changes against the real portal and API, but intentionally does not implement live invitation acceptance, dynamic memberships, account recovery, concurrent tenant migrations, or production capacity. A rollout needs verified acceptance for both identities and organisation admin, per-organisation support and recovery policies, an account merge/unlink plan, and an independently reviewed migration. No live sign-in settings or existing employee records were changed.
