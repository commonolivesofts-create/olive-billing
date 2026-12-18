# P04 backend candidate validation — 17 December 2026

Baseline: 37c6dc6 (P03 backend). Source archive contained the P03 frontend placeholder, not Rizwan's final validated P04 UI. Earlier P04 frontend preview was consulted for field mapping. No frontend code, P02/P03 source, credentials, installed Windows services, environment files, existing migration SQL or dependency versions changed.

## Scope

MVP-08 Customers, MVP-09 Services, MVP-10 Tax Rates. Fifteen authenticated endpoints, paginated search, create/read/update/status, unique records, exact decimal storage, tax references, transactional audit events, CSRF and origin checks. No hard deletes, no new external dependencies, no tax rate seed data.

## Validation

- Node 24.24.0, npm 11.21.3; existing lockfile installed with npm ci --ignore-scripts.
- TypeScript and production build passed.
- Automated suite: see final package result below. Fixture environment used synthetic credentials; unit/HTTP tests use mocked dependencies. No Windows TEST database was accessed here.
- Live TEST MariaDB migration, GRANTs, persistence, concurrent database behavior and actual frontend compatibility remain to be verified on Shahid's PC. The included verify-test script runs the real application with the established TEST database and existing TEST login. It creates unique synthetic records and deactivates them at the end. It never hard-deletes, alters existing master records or sends email.
- P03 live saves, asset verification, SMTP transport validation and contract approval remain separate outstanding work. P03 authentication and authenticated reads were previously verified. Existing system readiness continues to validate only P01/P02 migration markers; it is not evidence of P03/P04 schema readiness.
- No commit, push, merge, migration or GRANT executed on the user's environment.

## Windows rollout (TEST only)

1. Extract the incremental archive at C:\Users\Admin\Projects\olive-billing on a new feature/p04-backend branch based on feature/p03-backend. Stop the local TEST backend before live migration. Existing P03 branch remains unchanged.
2. Use npm run db:migrate:test from server only when authorized to apply 0004. The migration runner verifies existing checksums; if an earlier migration is PENDING or integrity fails, stop and report it instead of manually changing history.
3. After reviewing scripts/p04/grants-test.sql, run it as the authorized local DBA. The TEST account receives only SELECT, INSERT and UPDATE on the three new tables. Existing P02/P03 privileges remain.
4. From server in CMD, run:
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\p04\verify-test.ps1
   Enter the current integration.test TEST login password only when prompted. This script validates exact TEST DB target and uses a separate in-process application. Synthetic fixtures are retained inactive, including if a test fails and cleanup succeeds.
5. Start backend with node --env-file=.env.test --import tsx src/server.ts; coordinate front-end integration after both contracts are confirmed. Publish after local verification and the owner's authorization as usual.

## Artifact contents

Only new/changed P04 source, three automated test files, one migration, TEST grant and live verification scripts, API contract and this validation record. The project-level documentation snapshot was not rewritten to claim acceptance before evidence.

Final execution evidence: 19/19 test files, 188/188 tests passed (137 prior regression tests plus 51 P04 tests). The live TEST script also passed standalone TypeScript checking. Actual MariaDB and Windows PowerShell execution remain unverified.
