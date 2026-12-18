# Arrow HR: Egypt pilot shift schedule

Go to **Time and leave → Shift schedule** in the English or Arabic portal. Workspace admins can search active employees, assign day or overnight shifts, and cancel shifts before they start. Managers see their own shifts and those of active direct reports; other employees see only their own. Company and role checks are made on the server. Assignments and cancellations are audited, and cancelled shifts remain in the date-range view.

- Shifts use Africa/Cairo, can start up to 90 days ahead, and can be at most 16 hours. These are pilot limits, not statutory limits. Ambiguous or skipped local times are rejected explicitly.
- Overlapping shifts and approved leave are checked when assigning. A manager or HR approver must resolve an upcoming/in-progress conflicting shift before approving leave. Cancellation does not automatically reschedule the employee.
- The date range includes shifts that overlap any selected Cairo date, even when an overnight shift began the previous day. The table keeps the original start date. A shift ending at midnight does not count toward the following day. The picker and schedule are paginated.
- Schedules do not generate clock events, change paid hours, calculate overtime, or modify payroll, leave accrual or already-approved records. Recurring rosters, shift swaps, assignments to legal entities or sites, and payroll integration are not in this release.

QA uses only fictional data: `npm test` plus a local Cloudflare-compatible Worker smoke using the Wrangler dry-run bundle and pinned Miniflare. No dependencies or services are added to production.
