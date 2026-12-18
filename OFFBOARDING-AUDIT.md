# Egypt pilot: access cutoff audit

When an HR workspace administrator chooses **Offboard access** in the Employee Directory, the portal asks for explicit confirmation. The existing action disables the linked login, invalidates its sessions, and revokes approved browsers and scoped access without ending employment, modifying payroll, or finalizing settlement.

This change adds a separate **Access Audit** entry to the same transaction. Workspace administrators and users explicitly granted **Access Audit** can see the cutoff timestamp, actor and target account IDs. The audit entry contains no payroll, employee profile fields or lifecycle notes. The existing lifecycle milestone and authorized lifecycle audit remain separate.

The new entry applies to future successful cutoffs only. It does not backfill historical cutoffs or change access grants. Retry or denial paths do not add another cutoff entry.
