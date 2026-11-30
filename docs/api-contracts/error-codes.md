# Common error codes

Approved convention; detailed use per module.

## Standard error codes

| HTTP status | Error code             | Description                             |
| ----------- | ---------------------- | --------------------------------------- |
| 400         | BAD_REQUEST            | Malformed JSON or invalid request body  |
| 401         | INVALID_CREDENTIALS    | Invalid login credentials               |
| 401         | UNAUTHENTICATED        | Authentication required                 |
| 401         | SESSION_EXPIRED        | Session expired                         |
| 403         | FORBIDDEN              | Access denied                           |
| 403         | CSRF_INVALID           | Invalid CSRF token                      |
| 404         | NOT_FOUND              | Requested resource not found            |
| 409         | DUPLICATE_RECORD       | Duplicate record                        |
| 409         | INVALID_STATUS         | Invalid record status                   |
| 409         | INVOICE_ALREADY_ISSUED | Invoice already issued                  |
| 409         | BILLING_CYCLE_EXISTS   | Billing cycle already exists            |
| 412         | VERSION_CONFLICT       | Record version conflict                 |
| 413         | BAD_REQUEST            | Request body exceeds the allowed size   |
| 415         | BAD_REQUEST            | Unsupported request encoding or charset |
| 422         | VALIDATION_ERROR       | Request validation failed               |
| 429         | RATE_LIMIT_EXCEEDED    | Request rate limit exceeded             |
| 500         | INTERNAL_ERROR         | Unexpected internal error               |
| 503         | SERVICE_UNAVAILABLE    | Required service unavailable            |

## Module-specific error codes

The exact HTTP statuses for the following codes will be
defined in their respective module contracts:

- PAYMENT_EXCEEDS_BALANCE
- TAX_CONFIGURATION_REQUIRED
- PDF_GENERATION_FAILED
- EMAIL_SEND_FAILED

## Error handling rules

- Use the standard JSON error response structure.
- Return the appropriate HTTP status.
- Return Retry-After for HTTP 429 responses.
- Include requestId in every JSON error response.
- Include the matching X-Request-Id response header.
- Return an empty error.details array for general errors.
- Never expose credentials, SQL statements, stack traces
  or sensitive internal information.
- Frontend applications must handle errors using their
  error codes and HTTP statuses, not message text.

## Approval record

BE-01.05 foundation error-handling standards approved
on 30 November 2026.

Existing module-specific requirements remain unchanged.
