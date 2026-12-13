# Arrow HR · Product and release brief

## Direction
One global HR workspace, not one global rulebook. Arrow's Apex identity, a bilingual public site, and a separate private, Minia-inspired dashboard. Start with a synthetic-data pilot; activate real payroll by jurisdiction only after local review and parallel reconciliation.

## Benchmark and design choices

| Benchmark | What to adopt | Failure to avoid |
|---|---|---|
| [BambooHR](https://www.bamboohr.com/platform/hr-data-and-reporting/) and its [lifecycle tools](https://www.bamboohr.com/platform/onboarding/) | One employee record, scoped self-service and repeatable lifecycle checklists | Re-entering the same employee data into each module |
| [HiBob](https://www.hibob.com/use-cases/global-hr/) and its [Payroll Hub model](https://www.hibob.com/guides/payroll-hub-approach/) | Company-wide reporting with local work schedules, currencies and payroll providers | Hard-coding one calendar or one way to calculate pay |
| [Workday](https://www.workday.com/en-us/products/human-capital-management.html) | Conditional approvals and learning tied to skills | Giving every user the full policy admin interface |
| [Rippling](https://www.rippling.com/products/hr/time-and-attendance) and its [enrolled kiosk pattern](https://developer.rippling.com/documentation/rest-api/guides/kiosk) | Reviewable exceptions and a distinct approved time clock | Treating perfect GPS, owned phones or immutable browser identity as a given |
| [Deel](https://www.deel.com/solutions/payroll-engine/) | A shared calculation framework with local rules reviewed separately | Treating an estimate as an approved pay run or statutory filing |

Use [Minia](https://themesbrand.com/minia/docs/index.html) as a visual reference. The pilot uses original components; exact commercial source files would require a separate decision on the [license](https://themeforest.net/licenses/standard?license=extended).

## Plans
Prices are USD totals per term, not monthly charges. Trial: $0 for one calendar month.

| Term | Launch price | Proposed list price | Approximate effective monthly |
|---|---:|---:|---:|
| 1 month | $100 | $250 | $100.00 |
| 3 months | $150 | $500 | $50.00 |
| 6 months | $300 | $600 | $50.00 |
| 12 months | $500 | $1,200 | $41.67 |

The 3- and 6-month plans intentionally have the same effective monthly price. Reference values are proposed list prices, not established prior sale prices. Confirm their basis, renewal, invoicing, cancellation and taxes before publishing final commercial terms. Test an Egypt-eligible merchant account in sandbox first. [Paymob](https://developers.paymob.com/) is a candidate; recurring USD settlement and term support are not confirmed for Arrow. Use hosted payment entry and verified, replay-safe server-side events for entitlements; a return URL is not proof of payment.

## Policy coverage to build for general availability
| Layer | Production controls |
|---|---|
| Tenant | Language, accessibility, roles, policy permissions, reporting and retention |
| Legal entity | Country, legal identifiers, filing/export endpoints, holiday calendars and pay currency |
| Worksite/team | Time zone, workweek, shift patterns, geofence, accuracy/fallback and device enrollment |
| Employee contract | Leave accrual/carryover, overtime eligibility, approved pay components and visibility |
| Time-limited exception | Scope, reason, reviewer, effective dates, version and immutable decision history |

Apply effective dates, validation and test previews of policy changes. Keep an alternative for weak GPS, remote work or an unavailable device. No passive tracking or automatic discipline. Browser approval is revocable enrollment, not proof of immutable phone hardware. Define retention and review employee notices and monitoring lawful basis locally; see [GDPR data minimization](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/) and the [ICO's worker monitoring guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/monitoring-workers/data-protection-and-monitoring-workers/), where applicable.

## Production gates
1. Dedicated persistent, backed-up data store and independently deployed app. Do not put SQLite on Vercel's ephemeral function filesystem or reuse the Arrow Solutions/UniCare data stores. For Vercel, port persistence to a dedicated managed database before approving traffic. Alternatively, use a dedicated Node service with persistent storage. Confirm restore, isolation, performance and secrets handling.
2. Production identity controls: verified enrolment and invitations, account recovery, MFA or SSO, operational throttle/monitoring, delegated role reporting and security review. Use only fictional data until approved; do not publish demo credentials on a production user system.
3. Review the first jurisdiction with local payroll/legal specialists. For Egypt, start with the [ILO's Egyptian labor law index](https://natlex.ilo.org/dyn/natlex2/r/natlex/fe/results?clear=2&p2_country_filter=EGY&p2_home_flag=Y&p2_subject_classification_filter=01.02) and [Egyptian Tax Authority guidance](https://www.eta.gov.eg/en/node/440); validate parallel payrolls. No live payroll transfers or filing in the pilot.
4. Verify payment provider integration and webhooks in sandbox before offering paid checkout or enabling subscriptions. The trial must clearly disclose expiry and whether it renews. For production, require a documented export and grace-period policy.
5. After deployment and staging checks, add only the exact assigned `hr` record in Arrow's Cloudflare DNS zone. Leave apex, www and mail untouched. Verify HTTPS, direct and deep-link routes, locale redirects, no indexing/caching for portal pages, and no paid calls in test environments.
