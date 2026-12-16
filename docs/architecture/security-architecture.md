# Security architecture

Status snapshot: 7 December 2026.

Step 3.7 security design remains approved. P01 foundation implementation and combined regression verification are complete. FC-04 was accepted on 5 December 2026. Formal P01 closure remains pending FC-05 documentation approval, reviewed merge and explicit acceptance. P02 implementation is not yet authorized.

Accepted application implementation baseline: `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2` (PR #2 and PR #3 merged into develop).

The following status record distinguishes implemented foundation controls from approved future security requirements. No security requirement is removed or relaxed by this documentation update.

## P01 implemented foundation controls

| Control                 | Implementation and verification status                                                                                                                                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request identification  | Server-generated UUID before body parsing; matching `X-Request-Id` and JSON `requestId` in standard responses.                                                                                                                     |
| Request validation      | Strict JSON parsing with 100 KB (102400 bytes) limit; safe handling of malformed, oversized and unsupported encoding/charset requests; shared Zod validation middleware.                                                           |
| Error handling          | Stable error codes and sanitized messages; no stack traces, SQL or secrets in standard error responses.                                                                                                                            |
| Logging                 | Pino structured request logging and request ID correlation; sanitized request metadata rather than raw request URLs or bodies. Redaction requirements remain applicable to new modules.                                            |
| HTTP headers            | Helmet middleware and no-store headers on system endpoint results; HSTS disabled in development/test. Production serving-layer CSP and HTTPS configuration remain subject to deployment verification.                              |
| General rate limiting   | Foundation limit of 300 requests per minute per IP using an in-memory store; HTTP 429 with `Retry-After`. Production proxy trust, shared storage where needed and endpoint/account-specific policies remain outstanding.           |
| Database access         | Shared connection pool, parameterized foundation queries, transaction utility with cleanup and guarded migration execution. Runtime least privilege and explicit database session SQL mode/timezone enforcement require follow-up. |
| System probes           | Health and readiness expose only safe status responses. Neither probe requires authentication or CSRF in P01. Production readiness access must be restricted at the monitoring or proxy boundary.                                  |
| Frontend API foundation | Relative same-origin API requests, in-memory CSRF header support, safe general error handling and bounded GET-only transient retries. Server-side sessions, token issuance and CSRF enforcement are not implemented.               |
| Repository hygiene      | Environment secrets and generated artifacts excluded from publication; dependency audits and Gitleaks verification completed for the accepted baseline.                                                                            |

These controls were verified within the P01 foundation scope. They do not establish that protected business endpoints, financial operations or production infrastructure are secure or ready for release.

## Verification and remaining gates

- Backend regression: 32/32 passed. Frontend regression: 141 unit/component tests, 8 production-build browser tests and 4 live integration tests passed. Combined total: 185/185 executed automated tests passed.
- Foundation HTTP checks covered request IDs, security headers, rate limiting, validation and sanitized error responses. Final local health and readiness checks passed through the development proxy.
- Dependency audits reported zero known vulnerabilities at verification time. Gitleaks history/reflog, staged and working-directory scans reported no detected leaks. These are point-in-time results, not guarantees of security or absence of all secrets.
- A temporary local development database access exception was used during P01. It is not a production precedent or a change to the approved least-privilege requirement. Resolve restricted runtime and migration privileges before protected business data is introduced; keep actual account and connection details private.
- Frontend request ID consistency, safe handling of server field errors, runtime database session settings and local database exposure require follow-up as recorded in the [technical observations register](../development-workflow/technical-observations.md).
- Before P02 integration, review the authentication/session/CSRF contract, validate protected route behavior and verify the corresponding frontend cache and error handling. No P02 implementation is authorized by this document.
- Before production release, verify the actual deployment boundary, HTTPS, proxy trust, rate limiting, supported database/runtime, least privilege, backup/restore, repository controls and all applicable business security requirements. CI and branch protection enforcement are not established by P01 verification; mandatory reviewed PRs and publication checks continue to apply.

See the [P01 closure report](../development-workflow/p01-closure-report.md), [decision register](../development-workflow/decision-register.md), [system API contract](../api-contracts/modules/system.md) and [API standards](../api-contracts/api-standards.md) for supporting evidence and gates.

## Approved security design requirements

The original Step 3.7 requirements below remain in force. They describe the target architecture, not a claim that all controls are already implemented. Identity and session management, server-side CSRF, protected business operations, document security and production controls must be implemented and verified in their authorized phases.

### Identity and sessions

One initial Admin account, no registration or role master. Provision securely using backend command; no hardcoded password. Argon2id minimum m=19456 KiB, t=2, p=1, per-password random salt; benchmark. Password length 15-128, spaces/special chars allowed, no unjustified periodic reset. Verify current password before change. Never return password or hash. MFA/recovery decision before public release.

Persistent MariaDB-backed Express Session, no production MemoryStore, no JWT. Session cookie, HttpOnly, SameSite=Lax, host-only, path `/`; Secure in production HTTPS only. Idle and absolute timeouts are configured and enforced server-side. Regenerate session after login; revoke sessions after password change; destroy session and clear cookie on logout; clean expired rows. Frontend clears user and sensitive query cache on logout/session expiry. No tokens in localStorage/sessionStorage. Login failures generic.

### CSRF and request protection

Session-bound token from GET `/api/v1/auth/csrf-token`; send `X-CSRF-Token` on state-changing operations including login/logout; keep in memory, refresh after session regeneration. 403 `CSRF_INVALID`; no silent replay of financial writes. Verify trusted Origin/Referer as defense in depth. GET does not mutate business records. Same-origin proxy preferred; no unrestricted CORS. Only configured reverse proxy trusted. Helmet, CSP at actual serving layer, HSTS in production, MIME/frame/referrer protection, no sensitive caching or stack traces, request body size limits.

Configurable per-IP and per-account limits cover general API, login failures, password changes, SMTP tests, PDF generation and financial actions. Operational values are maintained in private configuration. Temporary restrictions, avoid permanent single-admin lockout; rate limit 429 with Retry-After. Review effectiveness and proxy trust.

### Data, secrets and documents

Restricted dev/test runtime accounts and distinct migration privileges; no root for Express, no global database changes. Parameterized SQL, allowlisted dynamic identifiers, transaction locking and unique constraints. No public DB, phpMyAdmin or internal API port. Server-only `.env` and production secret store; separate session/encryption keys; SMTP AES-256-GCM or protected secret reference, never return existing password. Verify SMTP TLS certificate; avoid arbitrary outbound destinations, validate SMTP configuration against approved policy. IRP credentials server-only. Pino redacts secrets, cookies, auth headers and sensitive bodies; append-only application audit events with actor/action/entity/time/request ID, redacted details. Audit and financial rows not deletable through normal APIs.

PNG/JPEG logo/signature, configured size limit; verify file contents and dimensions, generated storage identifiers, no executable uploads. Private file storage outside public roots; authenticated downloads, PDF from immutable snapshot, file hash. Protect CSV exports against formula injection. Do not commit storage, logs, DB dumps, keys or credentials. Financial idempotency and concurrency controls required; external SMTP/IRP retries reconcile uncertain outcomes.

### Repository and production

Public repository with company authorization dated 28 November 2026. Authorization excludes confidential information, credentials and sensitive infrastructure configuration. Follow the mandatory publication gate in `docs/development-workflow/publication-security.md`. Individual accounts, MFA, PR review, CI, branch protections on main/develop, no force push/deletion; enable supported secret scanning/dependency alerts. Rotate accidentally exposed secrets.

Production release requires supported database/runtime, HTTPS, restricted admin access, private storage, isolated environments, approved backup/restore and security tests. Recovery targets and backup schedules are maintained in the private operational register; verify that backup frequency and transaction-log recovery meet the approved RPO. Do not claim achieved until tested. Use synthetic data locally. Security verification includes unauthorized routes, CSRF, session expiry/revocation, injection, upload/download checks, idempotency, concurrent financial operations, redacted logs and recovery.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

Test persistence controls verified: restricted runtime grants, explicit session reservation, update-only session save, atomic password replacement and revocation, allowlisted audit insertion and rollback. HTTP authentication and middleware integration remain pending.
