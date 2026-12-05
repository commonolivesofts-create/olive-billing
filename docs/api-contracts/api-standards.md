# Shared REST API standards

Approved Step 3.5. Contract prefix `/api/v1`; relative client URLs through Vite proxy in development and same-origin reverse proxy in production. JSON except file transfer; camelCase payload, kebab-case resource URLs, snake_case database. GET reads; POST creates/actions; PATCH partial updates; PUT replacement where specified; DELETE only if explicitly permitted. No hard deletion of issued/posted records.

## Common API response standards

Success:

```json
{
  "success": true,
  "message": "...",
  "data": {},
  "requestId": "..."
}
```

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "customerName",
        "message": "Required"
      }
    ]
  },
  "requestId": "..."
}
```

- Use stable error codes and safe error messages.
- error.details must always be an array.
- Use an empty details array for general errors.
- HTTP 204 responses must not contain a response body.
- Never return HTTP 200 for an error.
- Never expose internal stack traces, SQL or secrets.

## HTTP status standards

| Status | Purpose                             |
| ------ | ----------------------------------- |
| 200    | Successful request                  |
| 201    | Resource created                    |
| 204    | Success without response body       |
| 400    | Malformed request                   |
| 401    | Authentication required or failed   |
| 403    | Forbidden or CSRF validation failed |
| 404    | Resource not found                  |
| 409    | Business or duplicate conflict      |
| 412    | Version conflict                    |
| 413    | Request body too large              |
| 415    | Unsupported encoding or media type  |
| 422    | Request validation failed           |
| 429    | Rate limit exceeded                 |
| 500    | Unexpected internal error           |
| 503    | Required service unavailable        |

## Request identification

- Generate a server-side UUID for every incoming request.
- Include X-Request-Id in response headers.
- Include the matching requestId in standard JSON responses.
- Generate request IDs before JSON body processing.
- Use request IDs to correlate sanitized application logs.

## Request body processing

- Default JSON request size limit: 100 KB (102400 bytes).
- Malformed JSON: HTTP 400, BAD_REQUEST.
- Oversized JSON: HTTP 413, BAD_REQUEST.
- Unsupported request encoding or charset:
  HTTP 415, BAD_REQUEST.
- Schema validation failures:
  HTTP 422, VALIDATION_ERROR.
- File upload limits must be defined separately
  in their respective module contracts.

These foundation standards were approved during BE-01.05
on 30 November 2026.

## Lists

page default 1, limit default 25/max 100, search, sortBy, sortOrder asc/desc and approved filters. Server allowlists sort/filter and stable tie-break. Data array plus meta.pagination `{page,limit,totalRecords,totalPages,hasNextPage,hasPreviousPage}`. Individual contracts define empty-page behavior. IDs strings; quantity, money, tax and FX decimal strings (no scientific notation for financial payloads); date YYYY-MM-DD; event UTC ISO timestamp; true booleans; nullable only by contract. PATCH omitted = unchanged; null = clear only if allowed.

## Security and consistency

Server-side sessions, HttpOnly cookie, state-changing X-CSRF-Token. `Idempotency-Key` on issuance, cancellation, payment record/reverse, note issue and recurring generation; same key for same logical retry, different payload conflicts. Record replay and business mutation atomically where possible; external calls reconciled. ETag/If-Match on mutable financial records; stale version 412 VERSION_CONFLICT. Required precondition behavior finalized per module. Backend authorizes every protected action and calculates final amounts.

## File transfers

Uploads multipart/form-data with verified size/content/type, private storage. PDF application/pdf, approved CSV/XLSX export, standard JSON errors. Authenticated downloads only. OpenAPI / Swagger planned at `/openapi.json` and `/api-docs` restricted in production. No endpoint is implemented yet.

## Contract checklist

Requirement, version, method/path, auth/headers, path/query/body schemas, data types/nullability, business and validation rules, HTTP status/error codes, response examples, concurrency/idempotency, tests and handoff status. Both developers approve changes before integration. Do not guess field names or use production mocks.
