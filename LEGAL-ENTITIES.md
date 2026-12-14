# Legal entities and employment assignments

Administrators can link legal entities under a parent, create positions for an entity, and optionally link positions to a managed department. An employee can have one position assignment for any given calendar date across the workspace. Effective dates are inclusive and interpreted by the workspace's operational time zone. Assignments must start today or later. Cancel a future assignment rather than deleting it, or end a current assignment prospectively. A position or entity with current or scheduled assignments cannot be archived. Changing an entity name or position title does not change names captured in existing assignments.

The entity, position and assignment endpoints are administrator-only and tenant-scoped. They do not allow manager or employee access, widen visibility anywhere else, or impose a new legal-entity authorization boundary on legacy modules. Existing employee profiles, manager hierarchy, payroll and attendance are not migrated or reassigned. Country selection records the jurisdiction; it does not activate statutory rules or legal compliance.

API tests cover cross-tenant identifiers, role denial, cycles, active dates, inclusive overlaps across entities, archival, read-only history, audit records, and stable cursor pagination.
