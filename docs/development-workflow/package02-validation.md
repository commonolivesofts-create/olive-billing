# Package 02 backend validation and handoff — 23 December 2026

Baseline: verified Package 01 published commit 2bbd558929ad6797ceb413663f22801f566abac0; code was built against the retained Package 01 source snapshot. This incremental patch preserves local unrelated project documentation and frontend changes. No dependencies, lockfiles, credentials or prior migration SQL altered.

## Requirement traceability

| Scope | Implementation | Acceptance |
|---|---|---|
| MVP-19.F01–F05 | Plan list/search/filter/detail/create/update, schedule and active/paused status | Schema, HTTP, repository and calendar tests; TEST and frontend acceptance pending |
| MVP-20.F01–F02 | Persist ordered templates, active lookups, exact decimal validation | Schema/repository tests; TEST persistence pending |
| MVP-21.F01–F04 | Due/upcoming list and calendar projection, worker/manual generate/retry, unique period and atomic draft/cursor | Unit, HTTP, mock SQL and worker tests; actual MariaDB concurrency via verifier pending |
| MVP-22.F01–F03 | Cycle and event history, predecessor/successor, invoice links and one-time duplicate | Repository/HTTP tests; payment screens require P10 |
| MVP-23.F01–F03 | Pause/resume retaining dates; contiguous renewal, version protection, immutable generated history | Repository/calendar tests; TEST and browser acceptance pending |

See billing-plans.md for implementation policy and detailed endpoints. The approved decision register still lists scheduling decisions as open. Conservative defaults are implemented for controlled TEST review: IST business day, stable/clamped month-end anchor, inclusive periods, advance/start and arrears/end, catch-up oldest first without silent skip, immediate pause/resume, no automatic proration, manual FX, contiguous renewal with old records retained. Automatic worker disabled by default. Confirm prior to real billing; no unsupported tax/FX or invoice issuance introduced.

## Local validation

- Node.js 24, existing installed dependency tree; no npm ci required for this patch.
- TypeScript production source check and build passed.
- Live TEST script typechecked separately. Vitest evidence in package02-evidence/vitest.txt.
- All local regression tests use synthetic env configuration and mocked SQL where indicated. No MariaDB daemon or authorized Windows TEST credentials available in this environment. No actual migration/grants, TEST writes, real SMTP, IRP, browser acceptance or Git operation executed here.
- Concurrency uses plan row locks, unique cycle and invoice period keys, single transaction; the real concurrency check is part of the owner-run verifier.

## Windows rollout (TEST only)

1. Confirm branch and base commit; extract from repo root (do not extract from server). Review migration 0006 and runtime grants.
2. From server: npm run typecheck && npm run build && node --env-file=.env.test node_modules/vitest/vitest.mjs run --maxWorkers=2 --no-file-parallelism
3. With approval, run npm run db:migrate:test then apply scripts/package02/grants-test.sql using root via password prompt on the established 3307 MariaDB instance. No development or production changes.
4. Run powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\package02\verify-test.ps1. Type TEST then existing authorized TEST login password. The verifier uses in-process Supertest against the real TEST database, no separate running API required; it generates only synthetic drafts. It retains plans (paused/completed/renewed), inactive masters, failed/recovered cycles and drafts for evidence. Do not issue those drafts.
5. Restart TEST backend using existing .env.test and current IP binding; verify /api/v1/ready (0006 required). Review staged changes including secrets scan, then owner-authorized commit and push. Send Rizwan the actual verified commit and API contract; he can integrate while Package 03 is developed on a separate branch.
6. Do not enable automatic worker until explicit owner coordination; set RECURRING_AUTO_DRAFTS=1 in local environment only after acceptance. On enable, all eligible due plans in that environment may create drafts. Disable by removing the variable and restarting. Do not run in production until deployment/acceptance gates.

## Remaining gates

- Live MariaDB 10.4.32 migration, grants and all acceptance checks on Shahid's Windows PC.
- Joint Rizwan contract acceptance and live integration; payment actions deferred to P10.
- Business-policy sign-off on scheduling defaults; real SMTP and applicable IRP verification still pending from Package 01.
- P10–P13 remaining packages and final consolidated acceptance. Do not mark MVP delivered or merge to develop/main from this package alone.
