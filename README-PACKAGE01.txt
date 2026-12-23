PACKAGE 01 — Invoice Management backend implementation candidate (P05–P07, MVP-11–18)
All eight requirement areas have source implementation in this consolidated ZIP.
Baseline recorded a0ffd5f; do not overlay either older incomplete Package01 ZIP first.
This is a candidate for owner TEST validation, not an accepted production release.
Read docs/api-contracts/modules/invoices.md and docs/development-workflow/package01-validation.md.
Windows: extract at repository root on dedicated feature branch; from server run npm ci,
npm run typecheck, npm run build, and:
node --env-file=.env.test node_modules/vitest/vitest.mjs run --maxWorkers=2 --no-file-parallelism
Migration 0005 and scoped TEST grants require owner authorization.
Real IRP public key/provider fixture and SMTP settings/authorized mailbox are not bundled.
No credentials, local .env, node_modules, or previous review-only files included.
