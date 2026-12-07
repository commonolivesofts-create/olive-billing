# Application architecture

Status snapshot: 7 December 2026.

Approved design baseline: Steps 3.2-3.3, 28 November 2026. P00 planning is complete. P01 application foundation implementation and combined regression verification are complete. FC-04 was accepted on 5 December 2026.

Accepted application implementation baseline: `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2` (PR #2 and PR #3 merged into develop). Formal P01 closure remains pending FC-05 documentation approval, reviewed merge and explicit acceptance. P02 implementation is not yet authorized.

The approved architecture remains unchanged. The implementation status below distinguishes delivered foundation capabilities from planned business modules and production requirements.

## Stack and boundaries

- Client: React 19, TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query, React Hook Form, Zod, Lucide React. Vitest, React Testing Library and Playwright.
- Server: Node.js, Express 5, TypeScript, mysql2, Zod, Argon2id, Express Session, Helmet, Express Rate Limit, Decimal.js, Pino, Nodemailer, TSX, Vitest, Supertest. OpenAPI/Swagger. SQL migrations.
- Shared: npm lockfiles, ESLint, Prettier, GitHub Actions when configured. Exact dependency versions and package layout are locked incrementally; do not install everything up front.
- Local database: existing XAMPP MariaDB, InnoDB, utf8mb4, phpMyAdmin. Local synthetic data only; supported database required for production. Installed version and connection settings are maintained privately.
- Runtime: Node 24 LTS common baseline, verified during P01. Align both developers and verify packages before changing dependency locks; installed machine versions are recorded privately.

### P01 implementation status

| Area | Delivered foundation | Remaining scope |
|---|---|---|
| Client | React, TypeScript, Vite, Tailwind, routing, shared UI, form utilities, API client and server-state foundation | Authentication screens, protected business modules, final branding and business dashboard |
| Server | Express, TypeScript, mysql2 pool, Zod validation, Pino logging, Helmet, rate limiting, transaction utilities and system routes | Authentication, persistent sessions, business authorization, financial calculations, SMTP and recurring jobs |
| Database | Versioned SQL migration runner, migration tracking and local connectivity checks | Business tables, controlled business seed data and production database provisioning |
| API | Relative `/api/v1` client integration, health/readiness endpoints, common response envelopes and OpenAPI contract | Authentication and business API contracts, protected file transfers and runtime Swagger serving |
| Quality | Backend Vitest/Supertest; frontend Vitest, React Testing Library, Playwright, ESLint and Prettier; TypeScript and production builds | Broader browser and accessibility coverage, release security and operational verification, CI configuration where approved |

Package manifests and committed npm lockfiles are the source of truth for installed dependency versions. The approved stack is not a claim that all planned packages are installed. Argon2id, persistent Express Session, Decimal.js and Nodemailer remain future implementation requirements; do not install them before the relevant authorized task. The OpenAPI specification is present and validated; runtime Swagger endpoints are not implemented in P01.

## Communication

```mermaid
flowchart TD
  U[Browser] --> V[React / Vite]
  V -->|relative /api/v1 via proxy| E[Express]
  E --> M[Middleware and routes]
  M --> C[Controllers and validation]
  C --> S[Business services]
  S --> R[Repositories and transactions]
  R --> D[(MariaDB)]
  A[phpMyAdmin via Apache] --> D
```

The diagram is the approved target architecture for same-machine development. P01 verifies the browser/client, Vite development proxy, Express middleware and system endpoints, and database connectivity/readiness path. Business controllers, services and repositories are introduced incrementally as their modules are authorized; the diagram does not imply those modules already exist.

For separate PCs use a specifically authorized private development connection or run the reviewed backend locally; do not expose DB/phpMyAdmin or public ports. Production: HTTPS same-origin reverse proxy serves client build and routes `/api/v1` to private Express; database remains private. Hosting not selected.

### Implemented request and database boundaries

- The client uses relative API URLs and the development proxy; production requires a same-origin reverse proxy. The Vite development proxy is not a production deployment configuration.
- Express assigns server-generated request IDs before JSON processing, uses sanitized request logging, applies foundational security headers and rate limiting, and returns consistent success/error envelopes.
- The API client validates response envelopes, handles transport errors and applies the approved limited GET retry policy. Mutations are not automatically retried. See [REST API standards](../api-contracts/api-standards.md).
- Health checks application liveness without a database query. Readiness checks MariaDB and the required applied migration. See [system API contract](../api-contracts/modules/system.md).
- Database access uses a connection pool and shared transaction utilities. Transaction failures are handled with rollback or connection disposal as appropriate; uncertain outcomes are not automatically retried.
- The migration runner records version, filename, checksum and execution status and uses a named lock. It is approved for the local development workflow only. See [migration guide](../database/migration-guide.md).

## Source organization

Single root repo `commonolivesofts-create/olive-billing`. Client owner Frontend developer; server owner Backend developer; docs jointly reviewed. No nested Git repositories.

Approved source organization: `client/src/`: app, assets, components/ui, components/common, layouts, features, hooks, services, styles, types, utils, tests, main.tsx. `server/src/`: config, database, middleware, modules, routes, utils, constants, jobs, types, app.ts, server.ts. Each business module uses routes, controller, service, repository, validation and types as needed. `server/migrations/` and `server/tests/` separate. Create directories incrementally, not empty scaffolding for all features.

The implemented P01 client API foundation uses `client/src/api/`. The approved source organization describes architectural responsibilities rather than requiring every listed directory to exist already. Retain the reviewed implementation structure; do not rename or create directories solely to match this document. New module-specific structure must follow the approved ownership and review workflow.

## Environment

Development listener and proxy settings come from environment configuration; API prefix `/api/v1`; business timezone Asia/Kolkata, stored timestamps UTC. No external database installation or existing XAMPP configuration changes are authorized by this document. Environment-specific secrets never in client. PDF renderer and database-backed recurring job design to be selected when applicable. Modular monolith; no microservices, external broker, Redis or Kubernetes required.

### Implemented environment controls and outstanding gates

- Backend environment validation and development/test database isolation are implemented. Keep runtime credentials and machine-specific settings private. The temporary local development database account exception is not approval for root access in test or production; restricted runtime and migration accounts remain required.
- The database client uses UTC conversion settings and preserves decimal values as strings. The migration runner sets session SQL mode and timezone for its own connection. Runtime pool session SQL mode and timezone enforcement remain an open technical observation; do not claim that every runtime connection enforces these settings yet.
- Client development proxy configuration is environment-driven. No server credentials belong in frontend environment variables or build output.
- Production hosting, HTTPS termination, trusted proxy settings, rate-limit storage, supported runtime/database selection, restricted database access, backup/restore and monitoring require separate approval and verification.
- Authentication, persistent sessions and CSRF enforcement are P02 scope, not delivered P01 functionality. Refer to [security architecture](security-architecture.md).

## P01 verification and acceptance boundary

| Verification | Recorded result |
|---|---|
| Backend automated regression | 32/32 passed |
| Frontend component and utility regression | 141/141 passed |
| Frontend production browser regression | 8/8 passed |
| Frontend live integration regression | 4/4 passed |
| Combined automated regression | 185/185 passed |
| TypeScript and production builds | Passed for client and server |
| OpenAPI contract validation | Passed during FC-02 |
| Local database connectivity and migration validation | Passed |
| Combined development proxy and system endpoint verification | Passed |
| Dependency audits and repository secret scans | No vulnerabilities or leaks reported by the executed checks |

The recorded checks support P01 foundation acceptance only. The automated regression count is not a code coverage percentage or production-readiness guarantee. Browser automation was Chromium-based. No new testing or source audit is performed by this documentation update.

Outstanding technical and production considerations are recorded in the [technical observations register](../development-workflow/technical-observations.md). Formal closure is governed by the [P01 closure report](../development-workflow/p01-closure-report.md), [decision register](../development-workflow/decision-register.md) and [implementation roadmap](../development-workflow/module-roadmap.md). No application, dependency, database or deployment change is authorized by this document.
