# P02 Frontend Authentication — Live Integration Checklist

**Project:** Olive Billing
**Status:** Prepared — Execution Blocked
**Frontend contract:** Approved (CT-01 to CT-12: 12/12 PASS)
**Frontend automated validation:** 259/259 PASS
**Backend authentication HTTP APIs:** Awaiting review and availability through `develop`

## 1. Preconditions

- [ ] Backend authentication implementation has passed independent review.
- [ ] Backend authentication changes are available through the approved `develop` branch.
- [ ] Frontend and backend developers have coordinated the integration window.
- [ ] Test database and authentication test accounts are ready.
- [ ] Backend migration and database permissions have been approved and verified.
- [ ] Five authentication endpoints are reachable under `/api/v1`.
- [ ] Existing frontend P02 contract remains unchanged.

## 2. Login

- [ ] GET `/auth/csrf-token` returns a valid token.
- [ ] POST `/auth/login` succeeds with valid credentials.
- [ ] Login response includes `data.user`.
- [ ] Session cookie is created securely.
- [ ] A fresh CSRF token is obtained after login.
- [ ] Invalid credentials return `401 INVALID_CREDENTIALS`.
- [ ] Invalid login does not authenticate the user.

## 3. Session Restoration and Expiry

- [ ] GET `/auth/me` restores an authenticated session.
- [ ] Refreshing the browser preserves a valid session.
- [ ] Anonymous users cannot access protected routes.
- [ ] `401 UNAUTHENTICATED` is handled correctly.
- [ ] `401 SESSION_EXPIRED` is handled correctly when returned.
- [ ] Expired sessions clear frontend authentication state and sensitive cache.
- [ ] Session expiry redirects users to login.

## 4. CSRF Protection

- [ ] CSRF token is retained in memory only.
- [ ] Protected POST requests include the `X-CSRF-Token` header.
- [ ] `403 CSRF_INVALID` triggers the approved recovery flow.
- [ ] Failed mutations are not automatically replayed.
- [ ] The user can explicitly retry after recovery.

## 5. Logout

- [ ] POST `/auth/logout` succeeds.
- [ ] Response contains `data: {}`.
- [ ] Backend session is invalidated.
- [ ] Frontend user state and sensitive cache are cleared.
- [ ] Protected pages cannot be accessed after logout.

## 6. Change Password

- [ ] POST `/auth/change-password` accepts `currentPassword` and `newPassword`.
- [ ] Incorrect current password returns `401 INVALID_CREDENTIALS`.
- [ ] Incorrect current password displays `Check your current password.`
- [ ] Incorrect current password retains the authenticated session.
- [ ] New password length is validated using Unicode code points (15–128).
- [ ] Passwords are not trimmed, normalized or truncated.
- [ ] Successful password change returns `data: {}`.
- [ ] Successful password change revokes the session and requires login again.
- [ ] The new password works and the previous password no longer works.

## 7. Final Acceptance

- [ ] All live integration scenarios pass.
- [ ] No regression in the approved frontend authentication contract.
- [ ] TypeScript, ESLint, Vitest, Playwright and production build pass.
- [ ] Any verified defects are documented and corrected through the approved workflow.
- [ ] Frontend and backend developers approve integration completion.

**Execution restriction:** Do not begin live authentication integration until backend approval and coordination are confirmed.
