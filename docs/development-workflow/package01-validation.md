# Package 01 consolidated review and validation
Source: olive-billing-source-20261222-145808.zip, recorded HEAD a0ffd5f78072a805ae379cd2f9d915849175f1cb.
Replaces both previous incomplete review ZIPs; neither earlier migration 0005 nor draft-only code should be installed.

## Implementation trace
- MVP-11: list/filter/detail (payment statuses limited to pre-P10 state).
- MVP-12/13: transactional draft header/normalized service lines; active references, decimal values, version controls.
- MVP-14: exact server preview and stored totals, domestic/non-GST/export with configuration gates.
- MVP-15: transactional sequence allocation, immutable issued snapshots, repeat issue, cancellation, no number reuse.
- MVP-16: pending release and manual IRP import, cryptographic QR + invoice binding, external operator verification, IRP reference on cancellation.
- MVP-17: private stored A4 PDF, company branding, QR, inline/download, hash validation.
- MVP-18: TLS-only SMTP attachment, durable history, explicit resend, idempotency and reconciliation.

## Evidence
Tested in isolated Linux workspace under Node 24.24.0, npm 11.21.3; installed pinned PDFKit, QRCode, Nodemailer and typings to support actual document/QR/email rendering rather than handwritten placeholder implementations. Earlier P02/P03/P04 source retained, readiness extended to 0005. Regression uses synthetic env configuration and mocked transactions/provider; no real credentials or database mutation. Full suite final transcript supplied in ZIP. Tests cover exact totals, validation/security, route contracts, mock issuance and immutable transitions, signed QR verification with synthetic RSA key, multi-page PDF, SMTP outcomes and idempotency. No live MariaDB executable or owner credentials available in remote workspace: SQL migration and privileges were not executed here. No live mail transmitted. Official IRP fixture/key not available, so applicable IRN real-provider compatibility is unverified. Frontend belongs to Rizwan; no frontend changes in this package. No Git commits/pushes/merges or environment changes made.

## Owner test and integration
1. Confirm current baseline and no previously applied 0005; use a new feature/package01-invoices branch and preserve local modifications.
2. Extract ZIP at repo root; npm ci, typecheck/build/full suite with .env.test.
3. Review and authorize migration 0005 and scoped grants against TEST only. No production or DEV changes.
4. Run scripts/package01/verify-test.ps1 once from server. The wrapper prompts for existing TEST password and optional authorized mailbox, consumes one TEST invoice number with explicit confirmation, retains synthetic invoice/cancel history and deactivates synthetic masters. Requires configured company/current FY series/default bank and tax setting NOT_APPLICABLE; does not modify existing settings. Do not fake pending CA or IRP decisions to make test pass. Real SMTP optional, IRP separately requires official approved evidence.
5. Handoff contract to Rizwan. Complete browser integration, visually inspect PDF and confirm acceptance; then commit/push reviewed files. No further partial ZIP necessary for setup. Fix only actual failures.

Final local verification: 27 test files and 279 tests passed; server typecheck, production build, and standalone TEST verifier TypeScript check passed. A generated synthetic PDF opened successfully in Poppler (A4, 595.28 × 841.89 pt); text extracted and first page visually checked. PDF full branding and official IRP QR visual acceptance remains with live TEST. Numeric totals and line monetary amounts have dedicated DECIMAL columns alongside the response snapshot JSON. Source invoice self-link is reserved for P09; billing plan and adjustment note cross-module foreign keys must be added in their respective migrations. No old migration files changed.
