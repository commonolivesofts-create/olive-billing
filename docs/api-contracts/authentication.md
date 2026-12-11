# P02 Authentication API Contract

**Contract version:** 0.2.0
**Status:** Approved for frontend/backend implementation
**Base URL:** `/api/v1`

## 1. General requirements

- Authentication uses server-managed sessions.
- Session identifiers are stored in HttpOnly cookies.
- All responses use the standard API envelope.
- Authentication responses must never expose password hashes or session identifiers.
- No public registration endpoint is provided.
- Requests use same-origin credentials.

## 2. Authentication endpoints

| Method | Endpoint                | Authentication                          |
| ------ | ----------------------- | --------------------------------------- |
| GET    | `/auth/csrf-token`      | Not required                            |
| POST   | `/auth/login`           | Not required; valid CSRF token required |
| GET    | `/auth/me`              | Required                                |
| POST   | `/auth/logout`          | Required; valid CSRF token required     |
| POST   | `/auth/change-password` | Required; valid CSRF token required     |

### GET /auth/csrf-token

Creates an anonymous session when necessary and returns its CSRF token.

Successful response: HTTP 200.

```json
{
  "success": true,
  "message": "CSRF token retrieved",
  "data": {
    "csrfToken": "64-character-hexadecimal-token"
  },
  "requestId": "uuid"
}
```

The token must be stored in memory by the frontend and submitted in the `X-CSRF-Token` header for state-changing authentication requests.

### POST /auth/login

Request:

```json
{
  "email": "admin@example.com",
  "password": "example-password"
}
```

Successful response: HTTP 200.

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "1",
      "name": "Administrator",
      "email": "admin@example.com"
    }
  },
  "requestId": "uuid"
}
```

Successful authentication must regenerate the session identifier and rotate the CSRF token.

Invalid credentials return HTTP 401 with `INVALID_CREDENTIALS`.

### GET /auth/me

Returns the currently authenticated user.

Successful response: HTTP 200.

```json
{
  "success": true,
  "message": "Current user retrieved",
  "data": {
    "user": {
      "id": "1",
      "name": "Administrator",
      "email": "admin@example.com"
    }
  },
  "requestId": "uuid"
}
```

Missing or revoked sessions return `UNAUTHENTICATED`.

Known expired sessions return `SESSION_EXPIRED`.

### POST /auth/logout

Requires an authenticated session and a valid CSRF token.

Successful response: HTTP 200.

```json
{
  "success": true,
  "message": "Logout successful",
  "data": {},
  "requestId": "uuid"
}
```

The server destroys the authenticated session and clears its cookie.

### POST /auth/change-password

Request:

```json
{
  "currentPassword": "current-password",
  "newPassword": "replacement-password"
}
```

Successful response: HTTP 200.

```json
{
  "success": true,
  "message": "Password changed successfully",
  "data": {},
  "requestId": "uuid"
}
```

The new password must contain 15–128 Unicode code points and pass the approved compromised-password checks.

Successful password replacement must revoke the user's existing sessions.

## 3. Session and CSRF requirements

- Cookie: HttpOnly, SameSite=Lax, host-only, Path=/.
- Secure cookie required in production over HTTPS.
- CSRF header: `X-CSRF-Token`.
- CSRF tokens are session-bound.
- CSRF tokens rotate after successful login.
- Frontend must not automatically replay failed state-changing requests.
- Session expiry must be enforced server-side.
- Frontend clears sensitive authenticated state after session expiry.

## 4. Password security

- Password hashing: Argon2id.
- Memory cost: 19,456 KiB.
- Time cost: 2.
- Parallelism: 1.
- Login/current-password input length: 1–128 Unicode code points.
- New-password input length: 15–128 Unicode code points.
- Passwords must not be silently trimmed or normalized.
- Authentication failures must not expose sensitive account details.

## 5. Standard error responses

| HTTP | Error code          | Meaning                           |
| ---- | ------------------- | --------------------------------- |
| 401  | INVALID_CREDENTIALS | Invalid login or current password |
| 401  | UNAUTHENTICATED     | Missing or revoked session        |
| 401  | SESSION_EXPIRED     | Known expired session             |
| 403  | CSRF_INVALID        | Invalid or missing CSRF token     |
| 422  | VALIDATION_ERROR    | Invalid request                   |
| 429  | RATE_LIMIT_EXCEEDED | Request limit exceeded            |

All errors use the standard API error envelope.

## 6. Implementation requirements

- Reuse the BE-02.02 MariaDB session store and lifecycle modules.
- Reuse the existing database transaction helper.
- Reuse the existing API response and error-handling utilities.
- Apply authentication-specific rate limiting.
- Maintain audit logging for security-relevant actions.
- Do not implement public registration.
- Do not modify the approved frontend contract without joint review.

## 7. Implementation status

Contract approved. Backend HTTP endpoints are not yet implemented.

Live frontend/backend integration remains pending until the five authentication endpoints are implemented and verified.
