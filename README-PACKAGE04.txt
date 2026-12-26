OLIVE BILLING - PACKAGE 04 (P12, MVP-28/29)
Incremental backend delivery against Package 03 commit
02509c4dcde96e52645a858edeb4d9fdff672f28.

Scope: billing dashboard, renewal/due queues, issued/unpaid/overdue, customer
invoice history and chain, currency-specific reconciliation, filtered CSV export.
No frontend edits, new dependencies, schema changes, migrations, root accounts,
GRANTs, environment files, external calls, or Git operations.

1. Extract ZIP into an empty staging directory (NOT the repository).
2. Review docs/api-contracts/modules/reports.md and the validation report.
3. Stop the existing backend; from staging run apply-package04.ps1 after reviewing
   its file manifest. It checks all payload hashes, checks app.ts against the
   exact baseline (LF or CRLF), stops on conflicts, backs up existing app.ts
   outside the repository, and requires typing APPLY. It never touches client/.
4. In server/ with Node 24, run npm run typecheck, npm run build and npm test
   with the synthetic test environment described in package04-validation.md.
5. Send results for review. After explicit owner approval only, run the live
   TEST verifier. Existing synthetic fixtures only; login/logout audit entries,
   no billing writes, no sequence consumption, mail or IRP.
6. Share API contract with Rizwan. Integrate frontend after review, then
   browser/TEST acceptance; owner handles Git commits/push/merge.
See docs/development-workflow/package04-validation.md.
