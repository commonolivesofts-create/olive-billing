# P01 Foundation API Contract - v0.1

Status snapshot: 7 December 2026.

Status: Implemented and tested. Joint backend and frontend contract review and coordinated integration verification completed during FC-02. Final combined regression and integration verification accepted during FC-04 on 5 December 2026.

Formal P01 closure remains pending FC-05 documentation approval, reviewed merge and explicit acceptance. P02 implementation is not yet authorized.

Accepted implementation baseline: `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2` (PR #2 and PR #3 merged into develop).

Machine-readable contract: [OpenAPI specification](../openapi.yaml), OpenAPI 3.0.3, API version 0.1.0. This documentation update does not change the endpoint contract or the OpenAPI specification.

Task references: BE-01.09 / FE-01.08.

## Common requirements

- Base path: /api/v1.
- JSON response format.
- No authentication or CSRF requirement for foundation probes.
- No request body or query parameters required.
- Server-generated UUID request ID.
- X-Request-Id header matches the JSON response requestId.
- Cache-Control: no-store for normal system endpoint results (health HTTP 200; readiness HTTP 200 and HTTP 503). Common middleware errors are not covered by this endpoint-specific header requirement.
- No business data, credentials, SQL statements, stack traces,
  database details or internal diagnostics in responses.

## GET /api/v1/health

Verifies application liveness without querying MariaDB.

HTTP 200:

```json
{
  "success": true,
  "message": "Application is healthy",
  "data": {
    "status": "healthy"
  },
  "requestId": "00000000-0000-4000-8000-000000000001"
}
```

The health endpoint remains available when MariaDB is unavailable,
provided the application process is running.

If the application is stopped, the client must handle the
network connection failure.

## GET /api/v1/ready

Verifies MariaDB connectivity and the required migration.

Current required migration:

- Version: 0001
- Filename: 0001_schema_migrations.sql
- Status: APPLIED
- Checksum: Must match the migration file SHA-256 checksum
  after normalizing CRLF line endings to LF.

Database connection acquisition and query operations have
a readiness deadline of 3000 milliseconds.

The current implementation validates migration 0001 only. Reading and hashing the packaged migration file precede the database readiness deadline; the deadline is not a guarantee of total HTTP response time.

HTTP 200:

```json
{
  "success": true,
  "message": "Application is ready",
  "data": {
    "status": "ready"
  },
  "requestId": "00000000-0000-4000-8000-000000000001"
}
```

HTTP 503 when MariaDB is unavailable, the required migration record is missing, invalid or pending, or database acquisition/query operations exceed the readiness deadline:

```json
{
  "success": false,
  "message": "Application is not ready",
  "data": null,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "details": []
  },
  "requestId": "00000000-0000-4000-8000-000000000001"
}
```

A missing or unreadable packaged migration file is a separate implementation concern: the file read can fail before the database readiness error handling and result in HTTP 500. This behavior requires targeted verification and contract review before any correction. See BE-R03 in the [technical observations register](../../development-workflow/technical-observations.md).

## Common error responses

Both endpoints use the approved common error response format.

- HTTP 429: RATE_LIMIT_EXCEEDED.
- HTTP 500: INTERNAL_ERROR.

HTTP 429 responses include the Retry-After header.

The application API rate limit is currently 300 requests per
minute per IP address, using an in-memory rate-limit store.

## Frontend integration requirements

- Use the existing relative API base path.
- Handle HTTP status and error codes instead of message text.
- Handle network errors independently.
- Do not display fake readiness or connectivity information.
- Do not expose internal diagnostics to users.
- Use the centralized API client and TanStack Query health/readiness hooks; validate response envelopes at runtime.
- Use the development proxy for live local integration. The production same-origin reverse proxy remains a deployment requirement, not an accepted production configuration.

### Approved frontend retry policy

- At most one automatic retry for an eligible transient GET failure.
- HTTP error responses eligible for retry: 502, 503 and 504, subject to error classification.
- Network or timeout failures are eligible when the associated HTTP status is absent, 200, 502, 503 or 504, subject to the same exclusions.
- Do not automatically retry HTTP 500, authentication, authorization, validation, rate-limit, cancellation or invalid-response errors.
- Honor a valid Retry-After value for eligible failures. Skip automatic retry when Retry-After exceeds 30 seconds; otherwise use a delay of at least one second and respect the valid server delay.
- Do not automatically retry mutation requests.

The HTTP 500 retry discrepancy identified in FC-01 was corrected during FC-02 in commit `b31c9d8c8185aa54249e8e79f00e3522a1394f49` before PR #3 was merged. Targeted regression and final combined regression passed. See [shared API standards](../api-standards.md) for common contract requirements.

The backend generates matching header and body request IDs. Frontend validation of header/body consistency remains a deferred observation (FE-R02); it is not claimed as implemented.

## Verification

Verified on 2 December 2026:

- Health API HTTP 200.
- Readiness API HTTP 200 with MariaDB available.
- Health API remains available with MariaDB unavailable.
- Readiness API HTTP 503 with MariaDB unavailable.
- Matching request IDs.
- No-store response headers.
- Missing migration handling.
- Pending migration handling.
- Invalid migration checksum handling.
- Database query failure handling.
- Simulated readiness timeout handling.
- Connection cleanup after timeout.
- HTTP security headers.
- API rate limiting.

Backend foundation regression suite:
32 automated tests passed across four test files.

The migration-related failure checks above concern migration records and database operations, including simulated failures and timeouts. They do not establish recovery from a missing packaged SQL file.

### Joint contract and integration verification - FC-02

- Reviewed the system API response envelopes, status codes, headers and frontend integration requirements.
- Validated the OpenAPI specification using Redocly CLI 2.0.0 with the specification ruleset; validation passed without errors.
- Confirmed the frontend retry policy correction and targeted regression results.
- Accepted the recorded live integration and failure/recovery evidence, including earlier developer checks.

### Final combined verification - FC-04

Verification completed on 5 December 2026 against the accepted combined develop implementation baseline.

| Regression category | Executed | Passed |
|---|---:|---:|
| Backend foundation | 32 | 32 |
| Frontend unit and component | 141 | 141 |
| Frontend production browser | 8 | 8 |
| Frontend live integration | 4 | 4 |
| Frontend subtotal | 153 | 153 |
| Combined total | 185 | 185 |

The backend subtotal includes 10 health/readiness tests. The frontend live integration subtotal includes system communication and dialog checks; not all frontend tests exercise system endpoints. Subtotals and repeated runs are not counted again in the combined total.

Final local runtime checks confirmed successful health and readiness responses through the frontend development proxy, matching request IDs and no-store headers. Database unavailability and failure/recovery evidence includes earlier developer integration checks and automated tests. Real database failure/recovery was not repeated on both machines during FC-04.

Browser automation covered Chromium only. Numeric source-code coverage was not measured. Production deployment, comprehensive security and recovery acceptance remain outstanding.

See the [P01 closure report](../../development-workflow/p01-closure-report.md) for consolidated evidence and limitations.

## Production considerations

- Restrict readiness access at the production monitoring
  or reverse proxy boundary.
- Configure trusted proxies and shared rate-limit storage
  where required by the deployment architecture.
- Maintain the required migration list as new migrations
  are introduced.
- Pending connection acquisition is not immediately
  cancellable; late connections are released.
- Complete production deployment and security verification
  before release.

## Approval record

The implemented system API follows the existing proposed
P01 response contract.

Joint contract review and coordinated integration verification were completed during FC-02. Implementation PR #2 and PR #3 were reviewed and merged into develop. FC-04 combined verification was accepted on 5 December 2026.

This records acceptance of the implemented foundation system API contract, not approval of future business endpoints or production deployment. Formal P01 closure and P02 authorization remain pending FC-05 completion and explicit acceptance.

No endpoint, response schema, source code or OpenAPI specification changes are authorized by this documentation update.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

Current backend implementation requires both migrations 0001 and 0002, each with matching filename, normalized checksum and APPLIED status. Missing/unreadable migration files fail readiness with the unavailable response. Database deadline remains 3000 ms, excluding file reading/hashing. Health and readiness HTTP 200 verified in the isolated test environment. Joint contract review remains required for publication; no response schema change proposed.

## P03/P04 readiness update - 19 December 2026

Current backend implementation validates migrations 0001, 0002, 0003 and 0004 (filename, normalized SHA-256 checksum and APPLIED status). Response envelopes, status codes and the 3000 ms database deadline are unchanged. In TEST the applied migrations and checksums match; `/ready` remains HTTP 503 until the authorized runtime `SELECT` grant on `schema_migrations` is applied. No migration or grant was executed by this documentation update.
