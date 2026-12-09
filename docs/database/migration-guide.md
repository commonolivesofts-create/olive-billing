# Migration and database access guide

Status snapshot: 7 December 2026.

P01 application foundation implementation and combined regression verification are complete. FC-04 was accepted on 5 December 2026. Formal P01 closure remains pending FC-05 documentation approval, reviewed merge and explicit acceptance. P02 implementation is not yet authorized.

Accepted application implementation baseline: `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2` (PR #2 and PR #3 merged into develop).

This guide records the implemented migration foundation and retains the approved database access, migration safety and future schema requirements. It does not authorize additional SQL execution or production deployment.

## 1. Database access and environment boundaries

- Continue using the existing XAMPP MariaDB and phpMyAdmin environment for authorized local development. Do not alter existing Apache, MariaDB, ports, users or unrelated schemas without separate approval.
- Provision only authorized application databases and restricted accounts. The approved target is separate development and test runtime accounts with access limited to their respective schemas, and distinct migration privileges. No root credentials in the application runtime target configuration.
- A temporary local development access exception was used during P01. This is not a relaxation of the approved least-privilege requirement or a production precedent. Resolve restricted runtime and migration privileges before protected business data is introduced.
- Keep database credentials, actual database names, machine-specific paths, ports and operational configuration private. Do not commit `.env` files, database dumps or backups.
- Use synthetic local data only. Keep the database and phpMyAdmin private. Use a supported database version and approved isolated environments for production.
- Automated database tests must not target development or production schemas. The test database must be isolated from the development database.

## 2. Implemented P01 migration foundation

| Item | Implemented behavior |
|---|---|
| Migration files | Versioned SQL under `server/migrations/` |
| Migration runner | Under `server/src/database/`; current execution scope is authorized local development on loopback |
| File naming | Four-digit version prefix and lowercase snake_case migration name; duplicate versions rejected |
| Tracking | `schema_migrations` records version, filename, checksum, execution status and application timestamp |
| Integrity | SHA-256 checksum after normalizing CRLF to LF; recorded migration history is validated |
| Concurrency | Database-scoped named lock prevents simultaneous migration execution |
| Execution states | `PENDING` before execution and `APPLIED` after successful completion |
| Session configuration | Migration execution establishes its own strict SQL mode and UTC session settings |
| Readiness | `/api/v1/ready` verifies database connectivity and the required applied migration record |

The initial migration is `0001_schema_migrations.sql`, version `0001`. The tracking schema is the only required migration in the accepted P01 readiness baseline. The runner bootstraps the tracking table, validates recorded history and checksums, applies eligible new versions in order and releases its lock and connection resources. A previously applied, matching migration is not executed again.

The migration runner is not an approved production migration mechanism. Production migration privileges, deployment workflow, supported database version, recovery and release procedures require separate verification and approval.

## 3. Approved migration sequence

| Phase | Planned schema scope | Status |
|---|---|---|
| P01 | Migration tracking foundation | Implemented and verified |
| P02 | Authentication tables | Not started; authorization required |
| P03 | Company and billing settings | Planned |
| P04 | Masters | Planned |
| P05 | Invoice drafts | Planned |
| P06 | Invoice issuance | Planned |
| P07 | Documents | Planned |
| P08 | Recurring plans | Planned |
| P09 | Billing cycles | Planned |
| P10 | Payments | Planned |
| P11 | Adjustments | Planned |

Add deferred foreign keys when their target tables exist. Approve column types, nullability, defaults, constraints, indexes and relationships before each module migration. Business seed data and any additional migrations require the relevant module approval. Never edit an already-applied shared migration; use a new forward migration for schema changes.

## 4. Controlled local migration procedure

The following commands are existing backend scripts, not instructions to execute them as part of FC-05. Run them only for an authorized database activity with the intended local environment selected, from `server/`:

```sh
npm run db:check
npm run db:migrate
```

Before execution:

1. Confirm the approved task, reviewed migration files, target database and environment isolation. Verify the database engine/version and account privileges.
2. Back up shared data as appropriate using the approved procedure. Keep backup files outside the repository and verify recovery requirements before changes.
3. Review existing migration history, checksums and pending versions. Stop on mismatches, unexpected records or incomplete migration states.
4. Use the migration runner and its named lock; do not execute the same migration manually in parallel.
5. Apply only eligible new versions. Verify the resulting tracking records, schema, constraints and indexes through approved database inspection, including phpMyAdmin where appropriate.
6. Confirm application readiness and relevant module tests. Record the results and handoff status without exposing private configuration.

Do not use these scripts to change unrelated databases, modify global database settings or bypass an unresolved migration failure. No migration or database change is required for this documentation-only closure activity.

## 5. Failure handling and recovery

MariaDB DDL may implicitly commit. A failed migration is not guaranteed to roll back atomically. Stop on an error or unexpected `PENDING` record, preserve the failure evidence and inspect the exact statements and schema changes already applied. Do not blindly rerun, delete tracking records, force `APPLIED` status or assume rollback.

Use a reviewed recovery or forward-fix procedure specific to the actual database state. Verify the target schema, migration history and checksums before resuming. Test fresh migrations and failure recovery against an isolated test schema.

During P01, a local checksum discrepancy was investigated against the actual schema and migration file. A local backup was taken and a narrowly scoped tracking-record correction was separately reviewed and authorized. The published migration was not edited. This was an exceptional local recovery, not a standard checksum repair procedure or authorization to bypass migration integrity checks. Backup restoration was not tested as part of that activity.

Production recovery, backup restoration, recovery point and recovery time objectives remain subject to approved operational procedures and verification. Do not claim successful restore or recovery targets based on backup creation alone.

## 6. Runtime database access and readiness

The implemented foundation uses a shared connection pool, parameterized foundation queries and a transaction utility with rollback and connection cleanup. Transaction errors are not silently retried; uncertain transaction outcomes require appropriate handling. Future business queries must use parameterized SQL and allowlisted dynamic identifiers, with appropriate constraints and transaction locking.

The approved runtime target remains strict database session SQL mode, UTC and least privilege. P01 pool date/time conversion settings do not by themselves establish the database session timezone or SQL mode. The migration runner's session configuration applies to its own execution, not automatically to every runtime pooled connection. Verify and enforce the runtime policy before dependent date-sensitive functionality; review this in P02 planning.

Readiness currently requires migration `0001`, filename `0001_schema_migrations.sql`, status `APPLIED` and a matching normalized checksum. Database acquisition and query operations have a 3000-millisecond readiness deadline. Migration file reading and hashing are outside that deadline. Missing, pending or invalid migration records and database failures are handled by the readiness service; a missing or unreadable packaged migration file can produce an internal error. See the [system API contract](../api-contracts/modules/system.md) for the precise response behavior.

Extend required migration verification as additional schema dependencies are introduced. Health remains independent of the database. Readiness is not a substitute for full schema, data integrity or production acceptance verification.

## 7. P01 verification evidence

| Verification | Recorded result |
|---|---|
| Local database connectivity | Passed |
| Migration validation | Version 0001 already applied; history/checksum validation passed |
| Backend automated regression | 32/32 passed, including transaction and readiness scenarios |
| Combined automated regression | 185/185 passed across backend and frontend suites |
| Final local integration | Health and readiness returned HTTP 200 through the development proxy |
| Failure handling | Earlier database-unavailable verification and automated missing/pending/checksum/query/timeout scenarios recorded |

FC-04 was accepted on 5 December 2026. These results describe the accepted implementation baseline and recorded verification evidence. They do not establish production migration readiness, full database recovery coverage or a new test run during FC-05.

## 8. Outstanding gates and references

Review the [technical observations register](../development-workflow/technical-observations.md), particularly BE-R01 (required migrations), BE-R02/BE-R03 (readiness file handling), BE-R04 (runtime session configuration) and BE-R05 (least privilege). Resolve applicable findings before accepting dependent functionality. Review private database access and production recovery requirements as recorded in the register.

The [security architecture](../architecture/security-architecture.md), [application architecture](../architecture/application-architecture.md), [implementation roadmap](../development-workflow/module-roadmap.md) and [decision register](../development-workflow/decision-register.md) remain applicable. SQL scripts, provisioning steps and tests for subsequent modules will be provided separately within their approved tasks.

Formal P01 closure and P02 authorization remain separate gates. No schema, application source, dependency or environment change is introduced by this guide.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

Migration 0002 is applied and verified in the isolated test environment only. Runtime readiness now requires both 0001 and 0002, matching normalized checksums and APPLIED status. Missing/unreadable migration files fail readiness. Runtime pooled connections establish UTC and strict SQL mode. Test commands are `npm run db:check:test` and `npm run db:migrate:test`; these are references, not new execution authorization. Backup verification passed; restoration remains untested. See [acceptance record](../development-workflow/be-02.02-acceptance.md).
