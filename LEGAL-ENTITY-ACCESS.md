# Read-only legal entity access

Administrators can explicitly grant one active manager read-only access to one currently effective legal entity. The manager can view the entity and its active positions in the new registers only. There is no access to parent or descendant entities, linked department details, employment assignments, access administration, or edit actions. This is not a legal-entity boundary for older Arrow HR modules; their existing permissions are unchanged.

Grant and revoke changes are audited. Removing access takes effect on the next register request without ending the manager's unrelated portal session. Deactivating the manager, changing their role, or archiving the entity automatically revokes the grant. Reactivation, promotion, or creating a new entity never restores or creates a grant. The administrator must explicitly grant a new scope.

When a grant exists, an administrator must revoke it before changing the entity to take effect on a future date. Managers cannot use filters, direct record IDs or paging cursors to extend access beyond the exact granted entity.
