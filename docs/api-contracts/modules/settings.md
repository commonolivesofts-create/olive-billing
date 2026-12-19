# P03 Settings API Contract — v0.2.0 (approved for implementation)

**Status:** Approved shared implementation contract (NEXT-002, 19 December 2026). Owners: Rizwan (frontend), Shahid backend agent. **Base:** `/api/v1/settings`. **Scope:** MVP-03–MVP-07, single company, single administrator.

> **NEXT-002 closure note — 19 December 2026:** Approved decisions O-1…O-5 applied. `NONE` SMTP encryption is removed; asset retrieval and singleton `null` behavior are documented; bank default/history rules, numbering lock, CSRF/origin/JSON and private-cache requirements are normative for NEXT-003. The latest frontend branch `origin/feature/frontend-authentication` (`29f8133`) supplies five static read-only shells to be wired, not rebuilt. Backend gaps (HTTP tests, CSRF/cache parity, bank default enforcement, readiness) were closed locally under NEXT-003 and are evidenced in `docs/requirements/Olive_Billing_MVP_Requirements_Status_Agent_Handoff.md` section 3.4; frontend wiring remains NEXT-003/NEXT-004.

## Shared behavior

All endpoints require the existing authenticated session. All mutations require the existing `X-CSRF-Token` header and same-origin session cookie. JSON keys are camelCase; database columns snake_case. GET responses: HTTP 200; successful PUT: HTTP 200; bank creation: HTTP 201; deletion: HTTP 200; validation errors: HTTP 422; business conflicts: HTTP 409; session/CSRF failures: HTTP 401/403. All JSON responses use `{ "success": true, "message": "...", "data": {...}, "requestId": "uuid" }`; failures use the approved error envelope. Never return passwords, encryption keys, internal SQL, or stack traces. Unknown fields rejected; trim ordinary text but never silently alter account numbers or identifiers. PUT is an update/upsert for singleton records and must not reset missing sections. All mutations are non-retrying; GETs follow existing retry policy. Protected responses use `Cache-Control: private, no-store`. Mutations require `Content-Type: application/json` (except multipart asset uploads) and, when browser origin headers are present, same-origin `Origin`/`Referer` and `Sec-Fetch-Site` checks equivalent to the P04 middleware. Singleton GETs may return `null` before first save; the frontend renders an empty form and sends a complete first PUT.

## Endpoint inventory

| Method | Path | Request / response data |
|---|---|---|
| GET | `/company` | `data.company` |
| PUT | `/company` | Company object; returns `data.company` |
| POST | `/company/logo` | multipart `file`; returns `data.asset` |
| POST | `/company/signature` | multipart `file`; returns `data.asset` |
| GET | `/assets/:id` | Image bytes with private/no-store headers; authenticated only |
| GET | `/billing` | `data.billing` |
| PUT | `/billing` | Billing object; returns `data.billing` |
| GET | `/banks` | `data.banks` array |
| POST | `/banks` | Bank object; returns `data.bank` |
| PUT | `/banks/:id` | Bank object; returns `data.bank` |
| DELETE | `/banks/:id` | Returns `data: {}`; reject 409 if referenced by issued documents or if it is the current default while other banks exist |
| PUT | `/banks/:id/default` | Returns `data.bank` |
| GET | `/tax` | `data.tax` |
| PUT | `/tax` | Tax object; returns `data.tax` |
| GET | `/email` | `data.email` (no password) |
| PUT | `/email` | Email object; returns `data.email` (no password) |
| POST | `/email/test` | `{ "recipient": "..." }`; returns `data: { "sent": true }` on confirmed send |

`/company/logo` and `/company/signature` accept one bounded image file (PNG/JPEG, 2 MiB maximum), verify actual file contents, and store privately through the controlled asset mechanism. Asset response: `{ "id": "string", "url": "/api/v1/settings/assets/<id>" }`. Do not accept arbitrary remote URLs. `GET /assets/:id` requires the authenticated session and returns the stored image bytes with the stored content type, `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. Uploading creates a new asset row; the company PUT references `logoAssetId`/`signatureAssetId`. Old assets are retained in the MVP and are not deleted by replacement.

## Data shapes

### Company (`company`)

```json
{
  "legalName": "Olive Software Private Limited",
  "billingAddress": "Address line(s)",
  "state": "Maharashtra",
  "pin": "411001",
  "country": "IN",
  "gstRegistrationStatus": "REGISTERED",
  "gstin": "27ABCDE1234F1Z5",
  "pan": "ABCDE1234F",
  "cin": null,
  "email": "billing@example.com",
  "phone": "+91 0000000000",
  "logoAssetId": null,
  "signatureAssetId": null
}
```

`legalName`, `billingAddress`, `state`, `pin`, `country`, `gstRegistrationStatus`, `email` required. `gstRegistrationStatus`: `REGISTERED` or `UNREGISTERED`; GSTIN required when registered. GSTIN: 15 uppercase alphanumeric characters with standard positional structure; PAN: 10-character Indian PAN structure; PIN: six digits for country `IN`. GSTIN/PAN consistency validated when both supplied. `cin`, `phone`, and branding assets nullable. Exact legal GST status and registration data are business-provided, never invented.

### Billing (`billing`)

```json
{
  "financialYear": "2026-27",
  "invoicePrefix": "INV",
  "startingNumber": 1,
  "padding": 4,
  "creditNotePrefix": "CN",
  "debitNotePrefix": "DN",
  "dueDays": 30,
  "currency": "INR",
  "terms": "Payment due within 30 days",
  "notes": "",
  "invoiceFooter": ""
}
```

`financialYear` format `YYYY-YY`, fiscal-year semantics April–March for Indian FY; prefixes 1–12 uppercase letters/digits/hyphen/slash (subject to final document series length); `startingNumber` integer 1–999999999; `padding` integer 1–9; `dueDays` integer 0–365; `currency` three-letter ISO code. Ensure generated invoice number including FY/series fits GST's 16-character limit. **No sequence consumption on PUT.** **O-2 approved:** issued series are locked; once any document in a series has been issued, changes to FY, prefix, starting number or padding for that series are rejected (409) and numbers are never reused. New configuration is allowed only for a future unissued financial year/series. `terms`, `notes`, `invoiceFooter` bounded text.

### Bank (`bank`)

```json
{
  "id": "string",
  "bankName": "Example Bank",
  "accountHolder": "Olive Software Private Limited",
  "accountNumber": "0123456789",
  "ifsc": "ABCD0123456",
  "swift": null,
  "branch": "Pune",
  "upiId": null,
  "isDefault": true
}
```

`id` server-generated, omitted on POST. `bankName`, `accountHolder`, `accountNumber`, `ifsc`, `branch` required for Indian bank accounts. Account number stored and returned as string, never a number. IFSC uppercase 11-character pattern `[A-Z]{4}0[A-Z0-9]{6}`. `swift`, `upiId` optional. Exactly one default bank must exist whenever at least one bank exists: creating/updating with `isDefault: true` atomically clears the previous default. Deleting the current default is rejected (409) while other banks exist unless another bank is promoted first; deleting the last bank is allowed. Once issued documents reference a bank, deletion is rejected (409) to preserve historical integrity. The historical-reference guard is required before P06 issuance; until invoice references exist, default-bank enforcement is testable in NEXT-003 and the retention rule remains a documented backend obligation.

### Tax (`tax`)

```json
{
  "irnApplicability": "PENDING_CONFIRMATION",
  "lutReference": null,
  "lutValidFrom": null,
  "lutValidTo": null,
  "exportTaxTreatment": "PENDING_CONFIRMATION"
}
```

`irnApplicability`: `PENDING_CONFIRMATION`, `APPLICABLE`, `NOT_APPLICABLE`. `exportTaxTreatment`: `PENDING_CONFIRMATION`, `LUT_WITHOUT_IGST`, `IGST_PAID`, `NOT_APPLICABLE`. LUT reference and dates are required when LUT treatment is selected; dates ISO `YYYY-MM-DD`, `lutValidTo >= lutValidFrom`. **O-1 approved:** settings do not themselves authorize statutory treatment; owner/CA confirmation remains pending and must be obtained before dependent invoice issuance. No IRP integration in P03.

### Email (`email`)

```json
{
  "host": "smtp.example.com",
  "port": 587,
  "encryption": "STARTTLS",
  "username": "mailer@example.com",
  "password": "new-secret-on-write-only",
  "fromName": "Olive Billing",
  "fromEmail": "billing@example.com",
  "hasPassword": true
}
```

PUT accepts `host`, `port`, `encryption`, `username`, `fromName`, `fromEmail`, and optional `password`. GET and PUT responses **omit `password`** and include `hasPassword`. Omitting `password` preserves the existing secret; never return a masked password as if it were the stored value. **O-4 approved:** `encryption` is `STARTTLS` or `TLS` only; `NONE` is rejected with 422 and must not be offered by the UI. `port` integer 1–65535; valid email syntax for sender/test recipient. Encrypt the secret at rest using the existing approved application secret-management pattern; never log or expose it. Test email uses saved settings and returns success only when transport confirms acceptance; report safe failure without exposing credentials. The current test-email throttle is process-global 15 seconds and returns 429; the frontend must not auto-retry. No unsolicited email sending.

## Acceptance tests

1. Authenticated reads and CSRF-protected writes; anonymous and invalid-CSRF requests rejected.
2. Company data roundtrip, GSTIN/PAN/PIN validation, valid and invalid image upload.
3. Billing data roundtrip; invalid numbering and changes conflicting with used sequences rejected; no number consumed by settings update.
4. Bank CRUD, atomic single-default enforcement, duplicate/conflicting updates and historical-reference protection.
5. Tax LUT conditional validation and pending-CA states preserved.
6. SMTP secret encryption and non-disclosure; update without password retains secret; controlled test-email success/failure.
7. Standard envelopes, request IDs, field errors, no unexpected mutation retries; existing P02 regression passes.
8. Authenticated `GET /assets/:id`; anonymous rejected; private/no-store headers; PNG/JPEG content validation.
9. Singleton GET returns `null` before first save; frontend renders empty form and completes first PUT.
10. Bank default enforcement: exactly one default while banks exist; default deletion rejected unless promoted; historical-reference rule recorded for P06.
11. P03 CSRF/origin/JSON parity with P04; private/no-store cache headers on settings responses.
12. Issued-series numbering lock (O-2): conflicting changes rejected 409; no reuse; no number consumed on settings save.
13. Email encryption rejects `NONE` (O-4); test-email 429/503 behavior handled without auto-retry.
14. Pending-CA states preserved (O-1); no statutory release before CA confirmation.

## Coordination notes

This contract is a concrete **implementation proposal** based on the approved P03 field inventory and existing P02 API conventions. Endpoint paths, optionality, enumerations and limits beyond the MVP requirements are proposed choices, not previously approved facts. Both developers should align once before coding against them. Do not execute migrations, modify environment credentials, commit, push, or merge without owner authorization.
