# P01 Foundation API Contract - v0.1

Status: Implemented and tested.
Final joint backend and frontend contract review pending.

Task references: BE-01.09 / FE-01.08.

## Common requirements

- Base path: /api/v1.
- JSON response format.
- No authentication or CSRF requirement for foundation probes.
- No request body or query parameters required.
- Server-generated UUID request ID.
- X-Request-Id header matches the JSON response requestId.
- Cache-Control: no-store for system endpoint results.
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
  "requestId": "example-request-id"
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

HTTP 200:

```json
{
  "success": true,
  "message": "Application is ready",
  "data": {
    "status": "ready"
  },
  "requestId": "example-request-id"
}
```

HTTP 503 when MariaDB or the required migration is unavailable,
invalid, pending or exceeds the readiness deadline:

```json
{
  "success": false,
  "message": "Application is not ready",
  "data": null,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "details": []
  },
  "requestId": "example-request-id"
}
```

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

Final joint contract review and foundation integration
approval remain pending.
