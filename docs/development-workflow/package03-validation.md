# Package 03 validation — 23 December 2026

Baseline: published Package 02 commit 236d131961783cd7bcf8644fa42e53d08fe2497c.
Scope: MVP-24/25 receipts, partial/full settlement and TDS, reversal history; MVP-26/27 linked credit/debit drafts, numbered issuance, immutable snapshots, PDF and email history. No frontend modifications.

Local source checks: TypeScript typecheck, build, verifier typecheck and 405/405 automated tests across 34 files passed. See package03-evidence/vitest.txt. Tests use synthetic environment and mock SQL/SMTP where applicable. No owner PC database was accessed, no migration or grant executed, no real email sent, no external IRP checked. Do not infer MariaDB acceptance from mocked tests.

Owner gates: approve TEST migration 0007 and restricted grants after reviewing SQL, then run interactive live verifier once. It uses the existing test user and synthetic invoice/company configuration; consumes one invoice, one credit and one debit sequence number permanently. Fixtures retained. Run only when confirmed NOT_APPLICABLE IRN, current FY billing and default bank exist in TEST. It does not send mail.

Open owner/CA decisions: TDS evidence beyond reference, foreign TDS, refunds/over-settlement, tax-only adjustment and real IRP applicability/provider fixture; conservative guards prevent unsupported operations. Production acceptance, browser integration, SMTP and applicable IRP live acceptance remain pending. Existing P02–P07 external gates remain open.
