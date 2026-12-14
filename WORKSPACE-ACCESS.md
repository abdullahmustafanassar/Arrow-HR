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

## Local workspace invitation and switching review

Run `ARROW_HR_WORKSPACE_SWITCH_FIXTURE=1 ARROW_HR_DEMO=1 ARROW_HR_DB=:memory: npm start` on loopback. This cannot be enabled in the hosted Worker. It seeds two fictional organisations. Sign in to Harbour Labs with `harbour-admin@example.test` and the local demo password. In Workspaces, create an invitation for the pre-bound fictional employee account. Share the code manually with the test recipient; no email is sent. In a different browser profile, sign in as the Northstar demo administrator, follow the two-account confirmation below, and switch to Harbour Labs. The linked role is Employee; no Northstar privilege travels with it.

Only a hash of the one-time code is stored. Codes expire after 15 minutes and can be cancelled or replaced. The signed-in recipient must match the pre-bound principal ID, and the issuer must still have Harbour administrator access. Accepting consumes the code and creates the membership in one transaction without changing the active organisation. Revocation ends any active Harbour session for that membership. Switching retires the prior context and does not extend its expiration. Accounts are never linked by name or matching email.

This preview exercises the real portal and API, but only for a predefined fixture pair. Before production, implement verified identity binding and a reviewed invitation delivery and recovery process, supported invitation roles and account-selection rules, tenant-level audit/retention and rate limits, and an independently reviewed data migration. No live sign-in settings or employee records change.

### Verify both existing accounts before linking

The preview no longer links accounts from a workspace invitation alone. For this synthetic review, Harbour's existing employee account signs in separately as `harbour-member@example.test` with fixture password `ArrowHR-Harbour!2026`, enters the admin's invitation, and gets a one-time account confirmation code. Keep that session active. Enter the invitation and confirmation together in Northstar's original signed-in session. A confirmation is valid for at most five minutes and is bound to the exact invitation, destination account and active sign-in session; cancellation, replacement and logout invalidate it. On successful acceptance the server retires the independently signed-in employee sessions and requires workspace switching for that linked account. Revoking the link removes switched access, but does not disable the original destination account; that is a separate administrator action.

This exercises second-account consent, not production identity verification or email delivery. For rollout, select a reviewed reauthentication or SSO approach, define handling for existing sessions and service accounts, and review account recovery, notification and unlink policies before migrating real accounts. No cross-account linking by email.

### Unlink and regain original access

From Northstar, the linked user can unlink their Harbour workspace by deliberately confirming and re-entering their Northstar password. The server validates the active original session again after verifying the password. Unlink invalidates the linked session and required membership proof without modifying HR records or original credentials. The pre-existing Harbour account can sign in separately with its own credentials unless disabled by Harbour; an unlink must not reactivate a disabled account. Re-linking requires a fresh invitation and proof of both accounts. This is not password recovery or an MFA reset. Live recovery and notifications remain separate release work.
