Olive Billing — Package 03 (P10–P11, MVP-24–27)
Incremental patch against Package 02 commit 236d131961783cd7bcf8644fa42e53d08fe2497c.
Only changed/new backend source, contracts, migration, TEST scripts and evidence.
No credentials, unrelated documentation, node_modules, generated dist or frontend files.
See docs/api-contracts/modules/settlements.md and docs/development-workflow/package03-validation.md.
After extracting to project root, validate typecheck/build/Vitest. With owner approval apply 0007 to TEST only and run scripts/package03/grants-test.sql.
The interactive verify-test.ps1 consumes THREE permanent synthetic TEST document numbers (invoice, credit note, debit note), retains auditable fixtures, never sends mail. Do not rerun unnecessarily.
External SMTP/IRP and owner/CA policies are unverified; do not use for real billing until approved.
