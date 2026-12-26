# Package 04 validation — 25 December 2026

Scope P12 / NEXT-013 / MVP-28–29: dashboard, invoice history, export.
Baseline published Package 03 commit 02509c4dcde96e52645a858edeb4d9fdff672f28.
All 127 backend repository files, including binary font and package lock, were
downloaded read-only from that ref and individually verified against Git blob
hashes. This isolated source copy is not Shahid's PC or working tree.

## Evidence

Node 24.24.0 / npm 11.21.3, repository-pinned dependency lock via npm ci.
TypeScript typecheck, production build, verifier typecheck and full automated
Vitest regression use synthetic runtime configuration and mocked SQL/SMTP.
Final results: 461/461 tests over 36 files (405 pre-existing + 56 new); typecheck, build and verifier typecheck passed. See package04-evidence/*.txt. No new npm dependencies. No live MariaDB connection,
migration, grant, external email/IRP, Git commit/push or frontend changes made.
Existing runtime SELECT permissions should suffice (verify during approved TEST).
The original app.ts is the only existing source file replaced.

## Traceability

- MVP-28.F01: upcoming renewals, separate due ungenerated cycles, due drafts, issued list.
- MVP-28.F02: unpaid (including partial) and overdue, currency-specific totals.
- MVP-28.F03: date/customer/currency filters, stable pagination.
- MVP-29.F01: invoice history and existing plan, cycle, source-invoice links.
- MVP-29.F02: cash received, TDS, credit/debit and outstanding per currency.
- MVP-29.F03: FY, overlapping service period, status, currency, invoice dates.
- MVP-29.F04: complete filtered CSV with explicit cap and formula protection.

## Local validation on the NEW PC

In normal PowerShell, from server/ (Node 24.21.0), run the following.
Use synthetic runtime values ONLY, not .env or .env.test for the automated suite.
All variables live in a child process and do not modify your current shell or
local configuration. Stop and report any failure; do not advance to live testing.

```powershell
fnm use 24.21.0
node -v
npm run typecheck
if ($LASTEXITCODE -ne 0) { throw "Typecheck failed" }
npm run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
node .\node_modules\typescript\bin\tsc -p scripts\package04\tsconfig.json
if ($LASTEXITCODE -ne 0) { throw "Verifier typecheck failed" }
cmd.exe /d /c 'set "NODE_ENV=test"&&set "PORT=5001"&&set "APP_ORIGIN=http://localhost:5173"&&set "DB_HOST=127.0.0.1"&&set "DB_PORT=1"&&set "DB_NAME=synthetic_dev"&&set "DB_USER=synthetic_dev"&&set "DB_PASSWORD=synthetic_no_connection"&&set "TEST_DB_NAME=synthetic_test"&&set "TEST_DB_USER=synthetic_test"&&set "TEST_DB_PASSWORD=synthetic_no_connection"&&set "SESSION_SECRET=synthetic_unit_test_session_secret_only_123456"&&set "MIGRATION_DB_USER="&&set "MIGRATION_DB_PASSWORD="&&set "NODE_OPTIONS="&&npm test'
if ($LASTEXITCODE -ne 0) { throw "Automated tests failed" }
```

## Owner approval gates (do not execute yet)

1. Review contract choices and local results.
2. Owner approves live TEST validation. Ensure XAMPP MariaDB runs on 3307
   with existing olive_billing_test (0001–0007 already APPLIED as verified on
   restored NEW PC). Stop existing API/worker and avoid concurrent changes
   to TEST fixtures during verification.
3. From server, Node 24: `& .\scripts\package04\verify-test.ps1`. The script
   checks TEST host, port, schema and restricted runtime identity, refuses
   other environments, prompts for explicit TEST authorization, then reads
   the current integration.test@olive-billing.invalid TEST login password
   securely. It performs normal auth/session/audit, independent SELECTs and
   report GETs. Existing synthetic Package 03 issued fixture required.
   Never create or issue a new document just to make this verifier pass.
4. Verify dashboard, history, filtered CSV and currency reconciliation (including
   multi-currency and upcoming renewal data if such fixtures already exist).
   The supplied verifier cross-checks one retained Package 03 synthetic
   customer; additional fixture coverage and browser integration remain pending.
5. Rizwan integrates approved contract using existing frontend API/session pattern.
   Review with UI acceptance evidence before owner-approved Git actions.
6. Existing owner/CA, SMTP, applicable IRP, production acceptance and P13
   release gates remain unchanged. No new migration 0008 is needed.

No overall module acceptance or release readiness is asserted from source tests.
