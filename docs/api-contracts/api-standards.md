# Shared REST API standards

Status snapshot: 7 December 2026.

The Step 3.5 design baseline and BE-01.05 request-processing standards remain approved. P01 foundation endpoints and shared middleware are implemented and tested. Joint contract verification (FC-02) is complete; combined regression and integration verification (FC-04) was accepted on 5 December 2026.

Accepted application implementation baseline: `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2`. Formal P01 closure remains pending FC-05 documentation approval, reviewed merge and explicit acceptance. P02 is not yet authorized.

The following standards distinguish the implemented foundation from requirements for future modules. No new endpoint, business rule or contract change is introduced by this documentation update.

Approved Step 3.5. Contract prefix `/api/v1`; relative client URLs through Vite proxy in development and same-origin reverse proxy in production. JSON except file transfer; camelCase payload, kebab-case resource URLs, snake_case database. GET reads; POST creates/actions; PATCH partial updates; PUT replacement where specified; DELETE only if explicitly permitted. No hard deletion of issued/posted records.

The development proxy and relative API URLs have been verified during P01. The production same-origin reverse proxy remains a deployment requirement.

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

The common JSON envelope and safe error handling are implemented in P01. The frontend API client validates response envelopes at runtime. Protected business APIs and file-transfer responses remain subject to their individual approved contracts. See [error codes](error-codes.md).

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

The table defines shared status conventions, not a claim that every status has an implemented business endpoint. Gateway responses (502 and 504) may occur outside the application; frontend handling does not require the backend to emit these statuses.

## Request identification

- Generate a server-side UUID for every incoming request.
- Include X-Request-Id in response headers.
- Include the matching requestId in standard JSON responses.
- Generate request IDs before JSON body processing.
- Use request IDs to correlate sanitized application logs.

P01 generates its own UUID before JSON parsing and returns matching header and body identifiers in standard JSON responses. Matching IDs were verified in the system API integration. The frontend currently does not enforce header/body consistency; safe mismatch handling remains FE-R02 in the [technical observations register](../development-workflow/technical-observations.md).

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
on 30 November 2026. The P01 implementation and applicable tests were reviewed during FC-02. The implemented HTTP 415 mapping concerns unsupported encoding or charset; broader media-type enforcement must be specified and verified per module.

Schema validation uses the shared backend validation middleware for body, path parameters and query parameters where applicable. Validation errors use safe field details. Before protected forms consume server-provided details, define safe field mapping and display behavior (FE-R03 and FE-R09).

## Foundation rate limiting and caching

- The current general API limit is 300 requests per minute per IP address using an in-memory store. HTTP 429 uses RATE_LIMIT_EXCEEDED and includes Retry-After.
- The normal health and readiness endpoint results include Cache-Control: no-store. This is an endpoint-specific requirement, not a guarantee for all common middleware error responses.
- Production proxy trust, shared rate-limit storage where required and authentication-specific limits remain future security requirements.

## Frontend API access and approved retry policy

Use the centralized relative API client, runtime response validation and TanStack Query for server-state management. Interpret HTTP statuses and stable error codes rather than matching message text. Handle network and timeout failures separately from HTTP and invalid-response errors. Do not display internal diagnostics or fabricated data.

The FC-02 correction in commit `b31c9d8c8185aa54249e8e79f00e3522a1394f49` aligns the implemented retry policy with the approved contract:

- At most one automatic retry for eligible transient GET failures.
- Eligible HTTP error statuses: 502, 503 and 504, subject to error classification.
- Eligible network or timeout failures: associated HTTP status absent, 200, 502, 503 or 504, subject to error classification.
- Do not automatically retry HTTP 500, authentication, authorization, validation, rate-limit, cancellation or invalid-response errors.
- Respect a valid Retry-After value (integer seconds or IMF-fixdate). Use a delay of at least one second for an eligible retry, respecting the valid server delay. Skip automatic retry when Retry-After exceeds 30 seconds.
- No automatic mutation retries. Financial idempotency and uncertain-outcome reconciliation remain separate requirements for future modules.

The correction passed targeted and combined regression verification. Automatic refetch on reconnect is currently disabled; review recovery behavior before protected API integration (FE-R04).

## Foundation contract and verification

- Implemented endpoints: GET `/api/v1/health` and GET `/api/v1/ready`. See the [system API contract v0.1](modules/system.md) for endpoint-specific behavior and readiness limitations.
- The [OpenAPI specification](openapi.yaml) uses OpenAPI 3.0.3, API version 0.1.0. Redocly CLI 2.0.0 specification validation passed during FC-02.
- FC-04 combined regression: 185/185 executed automated tests passed (32 backend and 153 frontend). Local integration confirmed health/readiness success, matching request IDs and expected endpoint headers. These results do not establish production readiness or coverage of future business endpoints.
- See the [P01 closure report](../development-workflow/p01-closure-report.md) and [technical observations register](../development-workflow/technical-observations.md) for evidence, limitations and follow-up gates.

## Lists

Approved standards for future list and business endpoints; P01 does not implement these endpoints.

page default 1, limit default 25/max 100, search, sortBy, sortOrder asc/desc and approved filters. Server allowlists sort/filter and stable tie-break. Data array plus meta.pagination `{page,limit,totalRecords,totalPages,hasNextPage,hasPreviousPage}`. Individual contracts define empty-page behavior. IDs strings; quantity, money, tax and FX decimal strings (no scientific notation for financial payloads); date YYYY-MM-DD; event UTC ISO timestamp; true booleans; nullable only by contract. PATCH omitted = unchanged; null = clear only if allowed.

## Security and consistency

Approved requirements for P02 and subsequent protected and financial modules; not implemented as business functionality in P01.

Server-side sessions, HttpOnly cookie, state-changing X-CSRF-Token. `Idempotency-Key` on issuance, cancellation, payment record/reverse, note issue and recurring generation; same key for same logical retry, different payload conflicts. Record replay and business mutation atomically where possible; external calls reconciled. ETag/If-Match on mutable financial records; stale version 412 VERSION_CONFLICT. Required precondition behavior finalized per module. Backend authorizes every protected action and calculates final amounts.

## File transfers

Uploads multipart/form-data with verified size/content/type, private storage. PDF application/pdf, approved CSV/XLSX export, standard JSON errors. Authenticated downloads only. OpenAPI / Swagger planned at `/openapi.json` and `/api-docs` restricted in production. File-transfer endpoints and the runtime OpenAPI/Swagger serving endpoints are not implemented in P01. The checked-in OpenAPI specification and the two implemented system endpoints are separate from these planned serving and file-transfer endpoints.

## Contract checklist

Requirement, version, method/path, auth/headers, path/query/body schemas, data types/nullability, business and validation rules, HTTP status/error codes, response examples, concurrency/idempotency, tests and handoff status. Both developers approve changes before integration. Do not guess field names or use production mocks.
