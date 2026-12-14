# Attendance and leave registers

Attendance Reports and Leave now read their own bounded, role-scoped registers rather than the 4,000-record recent workspace view. Direct navigation, sign-in, and actions from these screens use the lightweight session response. The attendance time clock, Vacations, Dashboard, payroll, and other older screens still use the existing workspace view; this change does not make their counts exhaustive.

Records are ordered by creation timestamp and then record ID, descending. This prevents approvals from moving a row in the sort order. Filters apply on the server: free text, exact status, and inclusive work date (Attendance) or request start date (Leave). Pagination works on current data, not a point-in-time snapshot. Use the filters again to see newly added or updated records. Cursor signatures bind tenant, account, current role, register and filters. Read permissions are recalculated each time: administrators see their tenant, managers see themselves and current direct reports, and employees see themselves. Existing action checks still apply. Entity grants do not extend these registers.

Only administrators see legal-entity attribution: the stored employment snapshot, a review indicator, or “Not recorded” on older records. Related payroll-readiness workflows are unchanged. Attendance CSV explicitly exports only the displayed page and rechecks authorisation before download; it is not a complete organisational extract.

Verification includes historical pending records beyond the recent-view cap, duplicate-free paging with 10,000 same-timestamp records per register, concurrent mixed-role reads, removal of a reporting line mid-session and session revocation. This is local test coverage, not production load certification.
