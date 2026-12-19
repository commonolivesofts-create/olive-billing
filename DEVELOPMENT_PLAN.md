# Olivesoft Billing - Development Plan

## 1. Objective

Develop a secure, scalable and maintainable billing application
using a coordinated frontend and backend development approach.

All functionality must follow the approved business requirements.
Additional modules require approval before development.

## 2. Developer Responsibilities

### Rizwan - Backend Developer

Working directory: server/

- Backend architecture
- Database design and migrations
- Authentication and authorization
- REST API development
- Business logic
- Request validation
- Error handling and security
- API documentation
- Backend testing

### Shahid - Frontend Developer

Working directory: client/

- Frontend architecture
- Application layout and navigation
- Reusable UI components
- Forms and tables
- API integration
- Frontend validation
- Loading and error states
- Responsive design
- Frontend testing

## 3. Shared Responsibilities

- Review business requirements.
- Finalize database and API contracts.
- Maintain common technical documentation.
- Coordinate shared configuration changes.
- Perform integration testing.
- Review pull requests.
- Resolve integration issues.

## 4. Development Phases

| Phase | Activity                              |
| ----- | ------------------------------------- |
| 01    | Previous setup cleanup                |
| 02    | Fresh project setup                   |
| 03    | Shared architecture and API contracts |
| 04    | Parallel development workflow         |
| 05    | Git branching and review strategy     |
| 06    | Module-by-module development          |

Application modules will be finalized from the approved
requirements before implementation begins.

## 5. Git Branching Strategy

### main

Contains stable and approved application code.

### develop

Contains integrated development code.

### feature/backend-\*

Used by Rizwan for individual backend features.

### feature/frontend-\*

Used by Shahid for individual frontend features.

### feature/integration-\*

Used for coordinated integration changes when required.

## 6. Feature Development Workflow

1. Review the business requirement.
2. Define the functional workflow.
3. Finalize the database design.
4. Prepare the API contract.
5. Review and approve the contract.
6. Create frontend and backend feature branches.
7. Implement frontend and backend independently.
8. Perform individual component testing.
9. Integrate frontend and backend.
10. Perform complete feature testing.
11. Create and review pull requests.
12. Merge approved changes into develop.
13. Update project documentation.

## 7. API Contract Rules

- API contracts must be documented before implementation.
- Backend developer owns the API implementation.
- Frontend developer reviews and follows the agreed contract.
- Endpoint names and data structures must remain consistent.
- Contract changes require agreement from both developers.
- Breaking changes must not be introduced without approval.

API documentation location: docs/api-contracts/

## 8. Security Standards

- Never commit actual environment files.
- Never expose passwords or database credentials.
- Validate all backend requests.
- Use parameterized database queries.
- Apply authentication and authorization where required.
- Return secure and consistent API error responses.
- Review dependencies before introducing them.

## 9. Code Quality Standards

- Maintain clean and modular code.
- Use consistent naming conventions.
- Create reusable components and functions.
- Avoid duplicate code.
- Follow the approved application architecture.
- Write meaningful commit messages.
- Test changes before creating pull requests.

## 10. Feature Completion Criteria

A feature is considered complete only when:

- Business requirements are satisfied.
- Backend implementation is complete.
- Frontend implementation is complete.
- API integration is successful.
- Validation and error handling are verified.
- Required tests pass.
- Code review is completed.
- Documentation is updated.
- Changes are approved and merged.

## 11. Development Restrictions

- Do not create separate Git repositories.
- Do not push incomplete features directly to main.
- Do not independently change shared API contracts.
- Do not introduce unapproved business functionality.
- Do not begin the next module without reviewing
  the current module.

## 12. Current Project Status

Previous project cleanup: Completed

Fresh project setup: In progress

Shared architecture: Pending

API contracts: Pending

Backend development: Not started

Frontend development: Not started

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

Foundation implementation is complete; P02 backend persistence technical validation is complete for BE-02.02. Full P02 and repository closure remain pending. The earlier project-status section is historical.

## 13. Verified status reconciliation — 19 December 2026

This section records the current verified position after reading the approved scope, the requirements handoff, this plan, the API contracts, migrations, source, tests and Git history. Historical sections above are preserved. No approved scope was changed, no migration was executed, and no commit/push was made during this audit.

### 13.1 Repository baseline

| Item | Verified state |
|---|---|
| Current branch | `feature/p04-backend` at `4d48499` |
| `develop` | `71f9f2d` (P01 baseline); P02/P03/P04 feature work is **not merged** into `develop` in the inspected history |
| P02 commits | Backend `5dda46e`/`06bb3fb`; frontend `0bfd17e`; integration merge `6c5335d` |
| P03 backend | `37c6dc6` implementation, `761595a` contract; branch `feature/p03-backend` |
| P03 frontend | `d41c078`…`29f8133` on `origin/feature/frontend-authentication` (17 Dec 2026): five static, read-only section shells; no API calls/forms/actions |
| P04 backend | `4d48499` on `feature/p04-backend`; migration, grants, verifier, contract and tests |
| P04 frontend | **Not present on any inspected local or remote branch** |
| Agent instructions | No `AGENTS.md` or `agent.md` at repository root; existing handoff remains the requirements baseline |
| Untracked files | `P03-PATCH-README.txt`, `P03-README.txt`, `README.txt` preserved; handoff itself was untracked before this audit |

### 13.2 Verified automated evidence

| Check | Result |
|---|---|
| Server `npm run typecheck` | Passed |
| Server `npm run build` | Passed |
| Server tests with `.env.test` (`node --env-file=.env.test node_modules/vitest/vitest.mjs run`) | 19/19 files, **188/188 tests passed** |
| Client `npm run typecheck` | Passed |
| Client `npm run build` | Passed |
| Client `npm test` | 10/10 files, **237/237 tests passed** |
| Client `npm run lint` | Passed |
| Live TEST migration/grants/P04 `verify-test.ps1` | Recorded prior evidence; not re-executed in this audit (authorization and credentials required) |

The server suite includes 51 P04 tests. P03 coverage is limited to schema and hardening tests; there is no P03 HTTP route test. Client tests on the current backend branch validate authentication, foundation and the older settings placeholder; Rizwan’s `29f8133` branch tests were inspected but not executed, and neither set validates integrated P03 forms or P04 masters because those integrations do not exist yet.

### 13.3 Phase-wise position

| Phase | Scope | Verified position | Remaining gate |
|---|---|---|---|
| P00 | Planning | Complete; approved baseline | Preserve signed scope/decisions |
| P01 | Application foundation | Implementation complete; 185/185 historical regression | FC-05 documentation review, reviewed merge, explicit formal acceptance |
| P02 | Authentication and security | Backend and frontend implemented; backend HTTP tests and live TEST login used by P04 verifier; frontend live checklist not evidenced complete | Formal P02 acceptance/merge, full live frontend checklist, security closure |
| P03 | Settings (MVP-03–07) | Backend implemented/tested; approved contract v0.2.0; migration 0003 applied to TEST per prior evidence; frontend is five static read-only shells with no API integration | NEXT-003: frontend wiring/forms, browser E2E, acceptance; backend hardening closed locally (section 13.11) |
| P04 | Masters (MVP-08–10) | Backend implemented/tested; approved contract v0.2.0; migration 0004/grants/live TEST passed per prior evidence; frontend absent on all refs | NEXT-004: full frontend implementation, browser E2E, acceptance |
| P05 | Invoice drafts/calculations | Not implemented; P02-P04 backend dependencies verified | P05 contract + owner/CA tax/decimal/numbering decisions; then implement/test (not gated on frontend acceptance) |
| P06 | Issuance and IRN | Not implemented | Blocked by P05; CA-confirmed numbering/IRN rules |
| P07 | PDF and email | Not implemented | Blocked by P06; provider/template decisions |
| P08 | Recurring plans | Not implemented | Blocked by P07; schedule rules |
| P09 | Cycles/continuity/renewals | Not implemented | Blocked by P08; idempotency and missed-cycle rules |
| P10 | Payments | Not implemented | Blocked by P06/P09; TDS/reversal rules |
| P11 | Corrections | Not implemented | Blocked by P06/P07/P10 |
| P12 | Dashboard/history | Not implemented | Blocked by P09–P11 |
| P13 | Production release | Not started | Full regression, security, backup/restore, UAT, approvals |

### 13.4 Requirement-level summary

- **MVP-01–02:** implemented; formal closure/acceptance evidence still pending.
- **MVP-03–07:** P03 backend built and locally tested; frontend has five static read-only shells only; not integrated or accepted. MVP-06.F04 remains owner/CA blocked.
- **MVP-08–10:** P04 backend built, automated tests pass, live TEST passed per prior evidence; frontend absent on all refs; not integrated or accepted.
- **MVP-11–29:** no verified implementation evidence. Do not mark any as started based on placeholder navigation.

### 13.5 P03/P04 backend review findings

P03 backend:
- Routes cover company, billing, banks, tax, email and asset retrieval under `/api/v1/settings`.
- AES-256-GCM protects the SMTP secret; GET/PUT never return the password; `hasPassword` is exposed.
- Billing updates reject issued-series renumbering through `issuedSeriesConflicts`; no sequence is consumed by settings.
- Gaps (contract issues resolved in v0.2.0; backend tasks for NEXT-003): no P03 HTTP route tests; P03 CSRF lacks the P04 origin/`Sec-Fetch-Site`/JSON checks and private cache header; bank deletion has no historical-reference guard; deleting the default bank can leave zero defaults; test-email throttle is a global in-process 15-second timer; readiness checks omit 0003.

P04 backend:
- 15 authenticated routes across customers, services and tax rates; no DELETE; status via `PATCH`.
- Strict schemas, exact decimal strings, transactional writes, row locks, tax-reference protection and audit rows.
- Gaps: contract is now approved v0.2.0 with decisions O-3 and technical choices accepted; readiness checks still cover only migrations 0001/0002 (add 0004 when authorized).

Frontend (NEXT-002 branch inspection, `origin/feature/frontend-authentication` at `29f8133`):
- P03 has five static section components whose fields are all `readOnly`; no API modules, validation, save, upload or test-email actions. `settings.test.tsx` asserts read-only fields and absence of actions, so tests must be replaced during integration.
- P03 shells omit `invoiceFooter`, bank `isDefault`, separate `lutValidFrom`/`lutValidTo` fields and `hasPassword`; “Test Recipient” is shown as a persisted settings field though it belongs to `POST /email/test`.
- P04 has no frontend on any local/remote branch; `customers` and `masters` remain disabled in navigation. Full detail is in the handoff section 3.2.

### 13.6 Current blockers

1. **P03 frontend is static.** Five read-only shells exist; API modules, controlled forms, missing fields, asset upload, persistence and E2E tests are still required (NEXT-003).
2. **P04 frontend is absent.** Customer, service and tax-rate pages/routes/API modules/tests must be built (NEXT-004).
3. **P03/P04 backend readiness residual.** Hardening, readiness 0004, HTTP/bank tests and grant scripts are implemented locally; TEST `/ready` still needs the authorized `schema_migrations` SELECT grant and live authenticated P03 verification still needs the TEST password. P03/P04 frontend integration remains pending.
4. **P03/P04 are not merged to `develop`.** Integration should occur on controlled feature/integration branches with reviewed PRs after authorization.
5. **Statutory gates remain open (O-1).** GST/export/LUT/IRN treatment requires CA/owner confirmation before dependent issuance (P06).

Contracts (v0.2.0) and ownership (Rizwan frontend, Shahid backend agent) are resolved and no longer blockers.

### 13.7 Immediate next development task

**NEXT-003 — P03 Settings integration and backend hardening.** Rizwan wires the five existing static shells at `origin/feature/frontend-authentication` (`29f8133`) to the approved v0.2.0 APIs and replaces read-only tests with integration/E2E tests. Shahid backend agent closes P03 HTTP-test, CSRF/origin/cache and bank-default gaps. Full task breakdown is in the handoff section 3.3.

Parallel/next: **NEXT-004** — P04 Masters frontend implementation on a separate coordinated branch. **NEXT-005** — consolidated P01–P04 acceptance. Backend P05 preparation is dependency-ready but implementation must not start before an approved P05 API contract and owner/CA tax/decimal/numbering decisions (section 13.12).

### 13.8 Completion rules retained

A feature remains incomplete until implementation, integration, validation/error handling, tests, review, documentation, approval and merge are evidenced. Placeholder UI, automated backend tests alone, or an unmerged feature branch are not acceptance. No phase percentage is claimed beyond the verified phase counts above.

### 13.9 NEXT-002 closure summary — 19 December 2026

- Latest remote frontend branch `origin/feature/frontend-authentication` is at `29f8133` (17 Dec 2026), ahead of the local `feature/frontend-authentication` ref at `0bfd17e`.
- P03 frontend shells exist but are static/read-only; P04 frontend is absent on every inspected ref and in stashes.
- Owner decisions O-1…O-5 approved: keep statutory decisions pending CA; lock issued numbering and prevent reuse; enforce unique Customer and Tax Rate names; SMTP `STARTTLS`/`TLS` only; Rizwan frontend / Shahid backend agent ownership.
- Contracts finalized as `settings.md` v0.2.0 and `masters.md` v0.2.0; NEXT-002 is complete.
- Technical actions are scheduled in NEXT-003/NEXT-004: P03 CSRF/cache parity, P03 HTTP tests, bank default enforcement, singleton response handling, throttle/asset documentation, readiness migration list, and full P04 frontend implementation.
- No migrations, credential changes, merges, commits or pushes were performed during NEXT-002.

### 13.10 NEXT-003/NEXT-004 handoff summary

- **NEXT-003 (P03):** reuse the five existing section shells; wire controlled forms, API modules, validation and tests; add `invoiceFooter`, bank `isDefault`, split LUT dates, `hasPassword` and separate test-email action; backend adds HTTP route tests, CSRF/origin/JSON and private-cache parity, one-default-bank enforcement and readiness alignment. Acceptance requires save/reload E2E, asset upload/preview, negative validation and test-email behavior.
- **NEXT-004 (P04):** build Customer, Service and Tax Rate pages/routes/navigation/API modules/tests against approved `masters.md` v0.2.0; no existing P04 frontend to reuse; keep separate but coordinated with P03.
- Full file-level instructions and acceptance gates are in `docs/requirements/Olive_Billing_MVP_Requirements_Status_Agent_Handoff.md` section 3.3.
- No migrations, commits, pushes or merges without authorization; P05 remains blocked.

### 13.11 NEXT-003 backend hardening — 19 December 2026

**Verified position:** P03 backend gaps from section 13.5 are closed locally. Detailed correction/evidence table is in the requirements handoff section 3.4.

- Shared `csrfProtection` middleware now serves P03 and P04 (CSRF token, cross-site rejection, origin/referer allow-list, JSON media type; uploads require multipart). All P03 responses set `Cache-Control: private, no-store`.
- Bank invariants enforced: one default whenever banks exist, default demotion/deletion rejected 409 unless last bank, duplicate account+IFSC rejected 409, historical `bank_account_id` references blocked via information_schema discovery (future invoices/payments). Asset uploads enforce single multipart PNG/JPEG within 2 MiB; asset reads reject non-image MIME.
- Readiness now requires migrations 0001-0004 checksums (covers P02-P04). TEST migrations 0001-0004 are applied with matching checksums, but live `/ready` returns 503 until the authorized `GRANT SELECT ON olive_billing_test.schema_migrations` is applied to the TEST runtime account; `scripts/p03/grants-test.sql` records P03 and readiness grants, and `scripts/p04/grants-test.sql` also records the readiness SELECT.
- Secret helper renamed from ignored `settings.secrets.ts` to `settings.crypto.ts` so normal Git tracking includes it; imports/tests updated. Optional TEST-only `TEST_BIND_HOST` LAN bind keeps loopback/private IPv4 only in `NODE_ENV=test`; production/development remain `127.0.0.1`.
- **Verification:** server `npm.cmd run typecheck` passed, `npm.cmd run build` passed, `node --env-file=.env.test node_modules/vitest/vitest.mjs run` passed **22/22 files, 232/232 tests** (adds `server-config.test.ts`, readiness 0004 test and `settings.http.test.ts`/`settings.banks.test.ts`; `system.test.ts` updated for 0004). Client results from prior run remain **10/10 files, 237/237 tests** with `--maxWorkers=2`; no client files changed. Live read-only checks: `/health` 200, anonymous protected routes 401 with `private, no-store`; authenticated live P03 verification not run (TEST password/authorization unavailable).
- **Still open in NEXT-003/004:** Rizwan's P03 frontend forms/API wiring and P04 frontend/browser E2E; P03/P04 uncommitted/unmerged; pending TEST readiness grant; authenticated live P03 verifier. No migrations, grants, credential changes, commits, pushes or merges were performed; Rizwan's frontend work was not modified.

### 13.12 P05 backend readiness and branch strategy - 19 December 2026

**Verdict: backend dependencies verified; P05 implementation NOT READY (contract and owner/CA decisions pending).**

| P05 prerequisite | Status |
|---|---|
| P02 auth, P03 settings, P04 masters backend code | Present on `feature/p04-backend` and pending readiness batch; server tests 232/232 |
| Migrations 0001-0004 applied in TEST with checksums | Verified read-only; 0005 not created |
| P03/P04 API contracts v0.2.0 | Approved and implemented; no approved P05 contract exists yet |
| Tax/rounding/FX/numbering decisions | Open in decision register (Owner/CA) - must be approved before P05 calculations/issuance |
| Readiness `/ready` in TEST | Pending `schema_migrations` SELECT grant (no grant executed) |
| P05 approved scope | MVP-11-14: invoice list, draft header, service lines, server-authoritative totals/preview; no issuance/IRN/PDF/email |
| Dependency on frontend acceptance | Not required to establish backend readiness; P03/P04 frontend integration is tracked separately |

**Safe Git strategy (commands only; execute only with authorization):**

1. From current `feature/p04-backend` at `4d48499`, create `feature/p03-p04-backend-readiness` (preserves P04 commit and isolates pending P03/P04 readiness).
2. Commit server hardening/tests/scripts and docs in logical commits; exclude untracked root `P03-PATCH-README.txt`, `P03-README.txt`, `README.txt`.
3. Push the readiness branch with `git push -u origin feature/p03-p04-backend-readiness`; do not merge without review.
4. After P05 contract and owner/CA decisions are approved, create `feature/p05-invoices` from the pushed readiness branch (or `develop` after authorized merge), never from uncommitted files.
5. Apply readiness grants only with DBA authorization, then re-run `/ready` and live TEST verifiers; do not run migrations/grants from this batch.

**P05 implementation sequence after approval:** migration 0005 (`invoices`, `invoice_lines`, constraints/indexes/grants) -> P05 API contract/schemas -> Decimal/tax calculation module + unit tests -> transactional draft CRUD/list/status and non-allocating numbering -> live TEST verifier + frontend editor/list -> consolidated regression/security review. Keep P05 not started until approval.

### 13.13 P02 TEST read-only verification - 19 December 2026

- Migration `0002_create_authentication_tables.sql` is `APPLIED` in `schema_migrations` with matching normalized SHA-256 checksum (0001/0003/0004 also match). The migration runner was not executed because it is not status-only and could apply missing migrations; no migration ran.
- `users`, `sessions`, `audit_logs` and `schema_migrations` exist with expected schema; no role/permission tables exist (single-administrator MVP).
- Dedicated TEST account exists and is active: id `1`, identifier `integration.test@olive-billing.invalid`, roles: none. Credential hash presence confirmed without reading/outputting the hash; seed process is `server/scripts/be0202/create-test-user.mts` (not run because account exists). Suitable for P02 acceptance once owner supplies/authorizes live login credentials.
- TEST environment verified: `NODE_ENV=test`, DB `olive_billing_test` at `127.0.0.1:3307`, runtime account `olive_billing_test_app`, API bound via `TEST_BIND_HOST` to a private TEST IPv4 address, `APP_ORIGIN` configured. Live `/health` 200, anonymous `/auth/me` 401, login route mounted; `/ready` remains 503 pending `schema_migrations` SELECT grant. No DB writes, credentials, migrations, grants, commits or pushes performed.

### 13.14 P05 backend readiness review - 19 December 2026

**Verdict: P05 NOT READY FOR IMPLEMENTATION.** Dependencies P02-P04 backend are present/verified; blockers are missing approved P05 contract and owner/CA decisions, plus pending readiness grant. Frontend acceptance is not a P05 backend prerequisite.

- **Approved scope MVP-11-14:** invoice list/search; draft header create/edit; draft service lines; server-authoritative totals/preview for domestic, non-GST and approved export cases. Excludes issuance/numbering (P06), IRN, PDF/email, plans, payments, notes, dashboards. Drafts never allocate invoice numbers.
- **Draft contract:** `docs/api-contracts/modules/invoices.md` v0.1.0-draft proposes `/api/v1/invoices` list/detail/create/replace-draft and stateless preview; all unresolved rules are marked P05-U01-U10 (GST/export/place-of-supply, FX/totalInr, rounding, tax-rate mapping, type/period/link semantics, FY/draft-number behavior, status filters, draft edit/discard/inactive masters, ETag/Idempotency, path/enums/nullability). Not approved; not implemented.
- **Readiness 503 fix (not executed):** runtime account `olive_billing_test_app@127.0.0.1` lacks `SELECT` on `olive_billing_test.schema_migrations`; minimum restricted correction is `GRANT SELECT ON olive_billing_test.schema_migrations TO 'olive_billing_test_app'@'127.0.0.1';` run by authorized DBA/migrator, then verify `/ready`. Already recorded in P03/P04 TEST grant scripts; no write/DDL privilege needed.
- **Pending Git review:** uncommitted changes on `feature/p04-backend` (`4d48499`) are NEXT-002/003 P03/P04 readiness hardening, tests, grants scripts, docs, P05 draft contract and handoff; exclude untracked root `P03-PATCH-README.txt`, `P03-README.txt`, `README.txt`. `settings.crypto.ts` is trackable normally after rename.
- **Publication strategy (commands only; not executed):** branch `feature/p03-p04-backend-readiness` from `4d48499`; separate backend vs docs commits excluding root text files; push after owner approval and publication-security check; review before merge. Branch `feature/p05-invoices` later from pushed readiness branch or merged `develop` after P05 approvals. No commits, pushes, merges, migrations, grants, DB writes or credential changes performed.
