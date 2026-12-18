# Arrow HR: pilot module status

The public portal is invitation-only. The gallery uses screenshots from a separate, local sample tenant. It does not contain production employee or applicant data.

| Area | In the pilot | Not part of this release |
| --- | --- | --- |
| HRIS | Indexed employee directory, reporting lines, managed departments, legal entity and position registers, dated assignments and role-based access | Entity-wide enforcement across legacy modules, document vault and enterprise retention workflows |
| Payroll and expenses | Draft estimates, approval and locking; internal expense claims and decisions | Payouts, statutory reporting, tax or pension engines, payment integrations |
| Time and leave | Location and browser-enrolment rules, punch register, attendance reports, employee requests, manager approvals | Hardware clocks, shift scheduling and multi-company policy routing |
| Benefits | Enrollment windows, employee requests, administrator decisions, internal review of change requests against existing enrollment | Carrier integrations, dependent records and statutory life-event eligibility |
| Recruiting | Internal requisitions and a manual candidate pipeline | Public careers site, job boards, automated screening, scheduling and offer delivery |
| Lifecycle | Onboarding, changes and offboarding records | Automated provisioning, access revocation or final settlements |
| Self-service | Employee attendance, leave, expenses, benefits, cases and assigned reviews | Employee self-serve payroll statements, full manager service catalog |
| Performance | Assigned reviews, employee reflection and manager or HR feedback | Goal cascades, ratings, 360-degree reviews or automated decisions |
| Learning | Course records and progress | Content delivery, certifications and integrations |
| Succession | Admin-only critical-role nominations and readiness steps | Automatic selection, mobility matching and succession simulations |
| Analytics | Four role-scoped dashboard charts and attendance reporting | Cross-entity reporting, headcount forecasting and analytics exports |
| Workflow handoffs | Admin-enabled links from confirmed hires to onboarding, and from approved source records to payroll-readiness reviews | Custom workflow builder, external actions, statutory calculations |
| Engagement and relations | Identified internal polls and private case intake/review | Anonymous surveys, open-text surveys, recognition and external reporting |

## Release checks

- Verify the dashboard and both Arrow language flags at desktop and mobile widths. Changing language must preserve sign-in and the current module.
- Check that IDs, private case details, review reflections, claims, candidate records and identified poll answers are limited to their tenant and intended roles.
- Only approved pilot screenshots may appear on the public website. Capture from a local ephemeral workspace, never a production account.
- The workspace currently uses a capped recent-record feed. A large-organisation production rollout needs server-side pagination, retention controls, broader role separation, load tests and audited operational procedures before making capacity commitments.
- Keep live payroll and external carrier, board and payment integrations disabled until scope, provider access, jurisdiction and tests are agreed.

### Benefits change requests

An active employee with an existing approved enrollment can submit the event category and date for internal HR review. The pilot accepts events from the effective date of the enrollment through today (at most 30 days old, using the workspace time zone). Employees can withdraw a pending request. A different workspace administrator can record a decision; approval rechecks active employment. An approval does not update coverage, dependents, payroll, or any carrier. The pilot does not collect family names, attachments, or medical details for these requests. The 30-day window and the 12-request cap per enrollment are internal pilot limits, not legal eligibility rules.
