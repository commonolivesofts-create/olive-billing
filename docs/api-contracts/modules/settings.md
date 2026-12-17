# P03 Settings API Contract — v0.1.0 (implementation handoff)

**Status:** Proposed shared implementation contract; requires Shahid/Rizwan confirmation before treating as approved. **Base:** `/api/v1/settings`. **Scope:** MVP-03–MVP-07, single company, single administrator.

## Shared behavior

All endpoints require the existing authenticated session. All mutations require the existing `X-CSRF-Token` header and same-origin session cookie. JSON keys are camelCase; database columns snake_case. GET responses: HTTP 200; successful PUT: HTTP 200; bank creation: HTTP 201; deletion: HTTP 200; validation errors: HTTP 422; business conflicts: HTTP 409; session/CSRF failures: HTTP 401/403. All JSON responses use `{ "success": true, "message": "...", "data": {...}, "requestId": "uuid" }`; failures use the approved error envelope. Never return passwords, encryption keys, internal SQL, or stack traces. Unknown fields rejected; trim ordinary text but never silently alter account numbers or identifiers. PUT is an update/upsert for singleton records and must not reset missing sections. All mutations are non-retrying; GETs follow existing retry policy.

## Endpoint inventory

| Method | Path | Request / response data |
|---|---|---|
| GET | `/company` | `data.company` |
| PUT | `/company` | Company object; returns `data.company` |
| POST | `/company/logo` | multipart `file`; returns `data.asset` |
| POST | `/company/signature` | multipart `file`; returns `data.asset` |
| GET | `/billing` | `data.billing` |
| PUT | `/billing` | Billing object; returns `data.billing` |
| GET | `/banks` | `data.banks` array |
| POST | `/banks` | Bank object; returns `data.bank` |
| PUT | `/banks/:id` | Bank object; returns `data.bank` |
| DELETE | `/banks/:id` | Returns `data: {}`; reject if historical invoice references require retention |
| PUT | `/banks/:id/default` | Returns `data.bank` |
| GET | `/tax` | `data.tax` |
| PUT | `/tax` | Tax object; returns `data.tax` |
| GET | `/email` | `data.email` (no password) |
| PUT | `/email` | Email object; returns `data.email` (no password) |
| POST | `/email/test` | `{ "recipient": "..." }`; returns `data: { "sent": true }` on confirmed send |

`/company/logo` and `/company/signature` accept one bounded image file (PNG/JPEG, 2 MiB maximum), verify actual file contents, and store privately or through the existing controlled asset mechanism. Asset response: `{ "id": "string", "url": "same-origin-controlled-url" }`. Do not accept arbitrary remote URLs. Existing asset retrieval and replacement semantics must be documented with implementation.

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

`financialYear` format `YYYY-YY`, fiscal-year semantics April–March for Indian FY; prefixes 1–12 uppercase letters/digits/hyphen/slash (subject to final document series length); `startingNumber` integer 1–999999999; `padding` integer 1–9; `dueDays` integer 0–365; `currency` three-letter ISO code. Ensure generated invoice number including FY/series fits GST's 16-character limit. **No sequence consumption on PUT.** Reject any configuration change that would reset or conflict with an already-used document series. The owner's numbering continuity decision remains required before issuing invoices in P06. `terms`, `notes`, `invoiceFooter` bounded text.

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

`id` server-generated, omitted on POST. `bankName`, `accountHolder`, `accountNumber`, `ifsc`, `branch` required for Indian bank accounts. Account number stored and returned as string, never a number. IFSC uppercase 11-character pattern `[A-Z]{4}0[A-Z0-9]{6}`. `swift`, `upiId` optional. Only one default bank; changing default must be atomic. Do not delete a bank referenced by issued documents if historical integrity would be affected.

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

`irnApplicability`: `PENDING_CONFIRMATION`, `APPLICABLE`, `NOT_APPLICABLE`. `exportTaxTreatment`: `PENDING_CONFIRMATION`, `LUT_WITHOUT_IGST`, `IGST_PAID`, `NOT_APPLICABLE`. LUT reference and dates are required when LUT treatment is selected; dates ISO `YYYY-MM-DD`, `lutValidTo >= lutValidFrom`. Settings do not themselves authorize statutory treatment; owner/CA must confirm before dependent invoice issuance. No IRP integration in P03.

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

PUT accepts `host`, `port`, `encryption`, `username`, `fromName`, `fromEmail`, and optional `password`. GET and PUT responses **omit `password`** and include `hasPassword`. Omitting `password` preserves the existing secret; never return a masked password as if it were the stored value. `encryption`: `NONE`, `STARTTLS`, `TLS`; `port` integer 1–65535; valid email syntax for sender/test recipient. Encrypt the secret at rest using existing approved application secret-management pattern; never log or expose it. Test email uses saved settings and returns success only when transport confirms acceptance; report safe failure without exposing credentials. Apply existing authentication/CSRF and appropriate test-email throttling. No unsolicited email sending.

## Acceptance tests

1. Authenticated reads and CSRF-protected writes; anonymous and invalid-CSRF requests rejected.
2. Company data roundtrip, GSTIN/PAN/PIN validation, valid and invalid image upload.
3. Billing data roundtrip; invalid numbering and changes conflicting with used sequences rejected; no number consumed by settings update.
4. Bank CRUD, atomic single-default enforcement, duplicate/conflicting updates and historical-reference protection.
5. Tax LUT conditional validation and pending-CA states preserved.
6. SMTP secret encryption and non-disclosure; update without password retains secret; controlled test-email success/failure.
7. Standard envelopes, request IDs, field errors, no unexpected mutation retries; existing P02 regression passes.

## Coordination notes

This contract is a concrete **implementation proposal** based on the approved P03 field inventory and existing P02 API conventions. Endpoint paths, optionality, enumerations and limits beyond the MVP requirements are proposed choices, not previously approved facts. Both developers should align once before coding against them. Do not execute migrations, modify environment credentials, commit, push, or merge without owner authorization.
