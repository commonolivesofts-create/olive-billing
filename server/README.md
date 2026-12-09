
# Backend Development

## Technology

- Node.js 24 LTS
- Express
- TypeScript
- MariaDB
- mysql2
- Zod
- Vitest and Supertest

## Installation

Run the following from the server directory:

    npm ci

Use the committed package lockfile.

## Environment Configuration

Maintain separate ignored environment files for runtime
and migration operations.

| File | Purpose |
| --- | --- |
| .env | Development runtime |
| .env.migration | Development migrations |
| .env.test | Test runtime |
| .env.test.migration | Test migrations |

Use .env.example as the configuration reference.

### Development Runtime

Required database configuration:

- NODE_ENV=development
- DB_HOST
- DB_PORT
- DB_NAME
- DB_USER
- DB_PASSWORD

PORT is required when starting the HTTP application.

### Development Migration

Required configuration:

- NODE_ENV=development
- DB_HOST
- DB_PORT
- DB_NAME
- DB_USER
- MIGRATION_DB_USER
- MIGRATION_DB_PASSWORD

The runtime username identifies the account that must
remain separate from the migration account.

### Test Runtime

Required database configuration:

- NODE_ENV=test
- DB_HOST
- DB_PORT
- DB_NAME
- DB_USER
- TEST_DB_NAME
- TEST_DB_USER
- TEST_DB_PASSWORD

DB_NAME and DB_USER identify the development environment
for isolation validation.

PORT is required when starting the HTTP application.

### Test Migration

Required configuration:

- NODE_ENV=test
- DB_HOST
- DB_PORT
- DB_NAME
- DB_USER
- TEST_DB_NAME
- TEST_DB_USER
- MIGRATION_DB_USER
- MIGRATION_DB_PASSWORD

Use a separate test migration account.

## Database Security

- Runtime accounts must not use root.
- Migration accounts must not use root.
- Runtime and migration identities must be separate.
- Development and test databases must be isolated.
- Runtime accounts receive only required table permissions.
- Migration accounts receive only required schema permissions.
- Runtime environments must not contain migration credentials.
- Local migrations require an explicit environment target.
- Database session timestamps use UTC.
- Database connections enforce strict SQL mode.
- Runtime connections disable multiple SQL statements.

Never commit actual credentials, database backups,
private configuration or operational secrets.

## Database Commands

Verify development connectivity and session settings:

    npm run db:check

Verify test connectivity and session settings:

    npm run db:check:test

Apply development migrations:

    npm run db:migrate

Apply test migrations:

    npm run db:migrate:test

Do not edit previously applied migration files.

## Development

Start the development server:

    npm run dev

## Verification

Run TypeScript validation:

    npm run typecheck

Run automated tests:

    npm test

Create the production build:

    npm run build

## Production

Production database provisioning, migration execution,
credential management, deployment and security controls
require separate release approval.

Local development configuration is not a production
deployment configuration.

## P02 authentication persistence (test implementation verified)

Migration 0002 defines users, sessions and audit_logs. Do not edit 0001.
Readiness requires both migration checksums and APPLIED status. If either required migration is missing or invalid, readiness returns 503; health remains available.
The session store requires explicit reserve() of a fresh server-generated SID before
Express saves it. Never reserve a previously issued SID. Login must regenerate,
reserve using the verified password hash, and only then expose the cookie.
Password changes must lock the user row, update the hash and revoke user sessions
in the same transaction. Middleware integration and live concurrency tests remain
required. Schedule cleanup only after integration. No session payload or hash logging.
Audit insertion accepts only allowlisted authentication actions and identifiers.
Runtime grants are applied separately after approved test migration: users SELECT
and UPDATE(password_hash,last_login_at,updated_at); sessions SELECT/INSERT/UPDATE/DELETE;
audit_logs INSERT; schema_migrations SELECT. No runtime audit UPDATE or DELETE.

### BE-02.02 persistence implementation

Use `bootstrapSession` only on the CSRF bootstrap endpoint and `establishAuthenticatedSession` only after successful credential and CSRF verification. Configure Express Session with `resave: false`, `saveUninitialized: false`, cryptographically random default SID generation and the approved cookie policy. Never reserve a client-provided or previously loaded SID. `replaceVerifiedPassword` locks the user, checks the verified hash, updates it, revokes sessions and inserts an audit event in one transaction. The caller must destroy its request session and clear its cookie after success; protected operations already in flight require their own authorization checks. Production auth routes are not wired by this batch.

Before migration approval run typecheck, test and build under Node 24. The lifecycle tests use actual Express middleware with a simulated SQL backend; they do not establish real transaction isolation. Review scripts in `scripts/be0202` without executing them. After separate approval, back up and verify the isolated test database, run `npm run db:migrate:test`, apply test grants as administrator, inspect schema with `verify-test.sql`, then verify constraints, runtime denials and both orderings of concurrent login/password replacement with separate connections. Never use development grants until test acceptance and separate approval. No migration or grant is authorized by this document.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

Test migration and grants completed; 84/84 regression tests, 103/103 security and cleanup checkpoints and 20/20 final checks passed. Full HTTP integration and the opposite concurrency lock order remain pending. See [acceptance record](../docs/development-workflow/be-02.02-acceptance.md).
