# Egypt pilot: assigned learning

The Training academy has an optional synthetic assignment workflow. It is **off by default** and is not part of a live deployment.

1. HR creates an active course with plain-text instructions and assigns it to an employee record with one active sign-in account.
2. The learner opens the assignment and submits written completion evidence. Instructions are snapshotted at assignment; later catalog edits do not change them.
3. HR independently verifies the submission. The learner can see the verified result and date after reloading.

No file uploads, external accreditation, certificates, or real employee data. Evidence is visible only to the assignee and same-company workspace administrators. Managers can take their assigned training but cannot review other learners' evidence. Audits record action and opaque assignment ID, not evidence. The view includes all open assignments (pilot cap: 200 per workspace, 50 per learner) and the newest 25 verified completions. Older verified assignments remain stored.

Run the isolated fixture and tests:

```sh
ARROW_HR_DB=:memory: ARROW_HR_DEMO=1 ARROW_HR_LEARNING_FIXTURE=1 PORT=43381 npm start
# In a separate shell with Python Playwright and Chromium available:
ARROW_HR_TEST_URL=http://127.0.0.1:43381 python test/learning-portal-smoke.py
npm test
```

Startup refuses the learning fixture without an in-memory demo, on a public bind, or with an origin override. The Cloudflare Worker does not enable this flag. A separate protected, synthetic hosted preview adapter and hosted end-to-end tests are required before reporting this workflow as hosted. No real-employee rollout is included.
