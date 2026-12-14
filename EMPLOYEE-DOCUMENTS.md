# Employee documents: private Cloudflare R2 fixture pilot

Use the existing Cloudflare Worker and bind a **private** R2 bucket. Keep metadata and audit events in SQLite, never document bytes. The current review build ships **no production bucket binding** and does not accept real files. Do not deploy the local config.

## Try locally
- Workers/R2: run Wrangler 4.173.1 with `dev --config wrangler.documents-preview.jsonc --local --ip 127.0.0.1` (no remote bindings).
- Node stand-in: `ARROW_HR_DB=:memory: ARROW_HR_DEMO=1 ARROW_HR_DOCUMENTS_FIXTURE=1 npm start`.
- Open `/portal/?module=documents`, use the fictional demo login, download the supplied PDF, then upload that exact PDF and download it again. English and Arabic are supported. The pilot rejects every other file, even another PDF.
- The Worker entry uses a separate local-only Durable Object namespace ID and has no production fixture access. Local uses native R2 Worker bindings; Node tests substitute an in-memory bucket implementing the same methods.

## Safety and isolation
The session determines the tenant; ordinary users and managers can access only their own files. Workspace administrators can review documents in their own workspace only. Payroll Reviewer and Access Auditor add no file permissions. Downloads are same-origin authenticated attachments with no public links, checked again after fetching the file. Upload and download are audited. A 128 KiB request limit, 5 MiB/300-file total fixture ceiling, and 1 MiB/75-file workspace ceiling are enforced in SQLite before writes. Unconfirmed deletes leave a hidden charged reservation. No filenames, employee names or emails are used in object keys.

## Gate for real data
Before any real upload, provision a new private standard R2 bucket for the approved jurisdiction (public URLs disabled), confirm billing and tenant terms, and use separate private quarantine and approved storage. Validate formats and content, use a private scanner (never send real personnel files to a public scanning service), and make pending/failed results non-downloadable. Bind the scan result to the exact stored object version and hash. Add allowlisted types and byte limits, per-workspace/global quota meters, retention and deletion/restore and abandoned upload reconciliation. Confirm access policy for document classes (personal IDs, medical records, contracts), and test revoked access, cross-tenant operations and recovery. A hard pilot cap must leave headroom for the account-wide free tier; free storage does not guarantee zero request, scanning or other service charges. No production configuration or real records are required for this review.
