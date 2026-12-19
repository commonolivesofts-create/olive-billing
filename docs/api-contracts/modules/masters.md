# P04 Masters API contract v0.2.0 (approved for implementation)

Status: approved shared implementation contract (NEXT-002, 19 December 2026). Owners: Rizwan (frontend), Shahid backend agent. Source baseline: `37c6dc682e68b54dbf3435b0488629cdd5345eec`. Approved business scope MVP-08, MVP-09, MVP-10 from `docs/requirements/mvp-scope.md`. No other master modules are in the approved MVP. The P04 backend implementation (`4d48499`) matches this contract; live TEST verification is recorded prior evidence.

> **NEXT-002 closure note — 19 December 2026:** Approved decision O-3 enforces unique Customer and Tax Rate names for the MVP. The remaining joint technical items are accepted as implemented: server-generated immutable `CUS-<UUID>` customer code, optional service category, nullable `taxRateId`, uppercase enum tokens, ISO date-only fields and direct data objects. No P04 frontend exists on any inspected branch (latest `origin/feature/frontend-authentication` at `29f8133`); the frontend alignment section below is the NEXT-004 implementation specification. See `docs/requirements/Olive_Billing_MVP_Requirements_Status_Agent_Handoff.md` section 3.3.

## Endpoint inventory

Base: `/api/v1/masters`. For each resource below, use the same methods and suffixes.

| Resource | Base URL |
|---|---|
| Customers | `/api/v1/masters/customers` |
| Services | `/api/v1/masters/services` |
| Tax rates | `/api/v1/masters/tax-rates` |

| Method | Suffix | Request | HTTP success and data |
|---|---|---|---|
| GET | no suffix | list query | 200, array with pagination |
| GET | `/:id` | ID only | 200, record |
| POST | no suffix | complete create object | 201, record |
| PUT | `/:id` | complete edit object | 200, record |
| PATCH | `/:id/status` | `{"active":false}` or `{"active":true}` | 200, record |

No DELETE endpoint. All creates start active. PUT preserves status and generated customer code. PATCH status works independently of form editing, and identical status requests are no-ops. Mutations do not automatically retry. IDs are decimal strings from unsigned BIGINT, never numeric JSON values. Date-only fields are YYYY-MM-DD. Response timestamps are UTC ISO strings. Monetary and tax values use decimal strings; no floating-point conversion in storage or transmission.

## Authentication and errors

All 15 methods require a current active P02 session. Use the same-origin Vite proxy and the existing API client. Mutations require the current session's `X-CSRF-Token` and `Content-Type: application/json`. Refresh the token after authentication as already implemented. Browser cross-site requests are rejected. When Origin or Referer is sent, the backend accepts the configured `APP_ORIGIN` and, outside production, local frontend origins `http://localhost:5173` and `http://127.0.0.1:5173`. Configure the actual approved frontend origin for any other deployment. Protected responses are private/no-store. Do not expose the backend directly to public networks.

Standard error envelope:

```json
{"success":false,"message":"Validation failed","data":null,"error":{"code":"VALIDATION_ERROR","details":[{"field":"rate","message":"Invalid decimal amount"}]},"requestId":"<server UUID>"}
```

| Status | Code | Meaning |
|---|---|---|
| 401 | UNAUTHENTICATED | Missing or inactive user/session |
| 403 | CSRF_INVALID / FORBIDDEN | Missing/invalid CSRF or untrusted browser origin |
| 404 | NOT_FOUND | Unknown ID or route |
| 409 | DUPLICATE_RECORD | Duplicate unique code/name |
| 409 | INVALID_STATUS | Tax still referenced by active service or concurrent database update |
| 415 | BAD_REQUEST | Mutation without JSON media type |
| 422 | VALIDATION_ERROR | Invalid ID, query, body or tax reference |
| 429 | RATE_LIMIT_EXCEEDED | Existing API limit |
| 500 | INTERNAL_ERROR | Unexpected failure, safe message |

Shared middleware also handles malformed JSON and oversized request bodies. Do not display raw errors or retry mutations automatically. Refetch and reconcile after ambiguous failures.

## Listing, search and pagination

Example: `GET /api/v1/masters/customers?page=1&limit=25&search=olive&status=active&sortBy=name&sortOrder=asc`.

| Query | Allowed / default |
|---|---|
| page | integer 1–1,000,000, default 1 |
| limit | integer 1–100, default 25 |
| search | trimmed literal substring, max 200 characters, default empty |
| status | active / inactive / all, default active |
| sortBy | name / id / createdAt / updatedAt for all; code for customers/services; effectiveFrom for tax rates; default name |
| sortOrder | asc / desc, default asc |

Search covers customer name/code/contact/email/phone/GSTIN, service code/name/description/SAC/category and tax name/treatment. Uses escaped SQL wildcard characters and case-insensitive database collation. Results have stable ID tie-break. A page beyond the end returns an empty array and actual pagination. No records yields totalPages 0. Use the existing centralized API client's meta field.

```json
{"success":true,"message":"Master records retrieved.","data":[],"meta":{"pagination":{"page":1,"limit":25,"totalRecords":0,"totalPages":0,"hasNextPage":false,"hasPreviousPage":false}},"requestId":"<server UUID>"}
```

Individual record responses use direct data objects (not nested under a customer/service/tax key). Each response includes id, active, createdAt, updatedAt, plus all input fields. Customers additionally return customerCode. These metadata fields are response-only; omit them on create/edit. The backend uses strict object validation, including explicit null wherever allowed. No unapproved rate seeds or tax classifications are selected automatically.

## MVP-08 customer

POST or PUT body:

```json
{
  "name":"Test Customer",
  "contact":null,
  "email":"test@example.invalid",
  "phone":null,
  "address":"Test address",
  "country":"IN",
  "state":"Maharashtra",
  "pin":"411001",
  "gstin":null,
  "gstType":"UNREGISTERED",
  "currency":"INR",
  "dueDays":30
}
```

| Field | Validation |
|---|---|
| name | required non-empty text, max 200; unique case-insensitively |
| contact | null or non-empty text max 150 |
| email | null or valid email max 254 |
| phone | null or text max 30 |
| address | required non-empty text max 1000 |
| country | two uppercase letters, use country code, e.g. IN |
| state | required non-empty text max 100 |
| pin | null or up to 16 chars; when country IN and supplied, exactly six digits |
| gstin | null or structured 15-character uppercase GSTIN; required for REGISTERED, COMPOSITION, SEZ |
| gstType | REGISTERED / UNREGISTERED / COMPOSITION / SEZ / EXPORT |
| currency | three uppercase letters, UI should use approved currency choices |
| dueDays | JSON integer 0–365 |

customerCode is generated once by server as CUS- followed by UUID in uppercase, and never edited. Name uniqueness matches the frontend preview's duplicate check and is a proposed additional constraint. GSTIN format does not verify official registration or tax eligibility. Future invoicing must obtain actual approved tax configuration. 

## MVP-09 service

```json
{
  "code":"CONSULT",
  "name":"Consulting",
  "description":"Consulting services",
  "category":"CONSULTING",
  "sac":"998313",
  "unit":"Hour",
  "rate":"1000.00",
  "currency":"INR",
  "taxRateId":"1"
}
```

| Field | Validation |
|---|---|
| code | 1–40 ASCII letters/digits/underscore/hyphen, begins alphanumeric; uppercase normalization, unique |
| name | required text max 200 |
| description | required text max 2000 |
| category | null or SOFTWARE / AMC / SUBSCRIPTION / CONSULTING / OTHER; optional category retained from existing frontend preview |
| sac | null or 4–6 digits as string |
| unit | required text max 50 |
| rate | unsigned decimal string, up to 14 integer digits and six decimal places; no scientific notation |
| currency | three uppercase letters |
| taxRateId | null or existing tax rate ID string; active services require any selected tax rate to be active |

DB returns rate with six fractional digits. Never parse money as JS float. Use a tax-rate dropdown with actual record IDs. Null means no default tax rate selected, not a zero tax rate. Selection must be checked against the actual invoice date and approved treatment in P05. P04 config does not decide GST applicability. An inactive service may retain its historical tax reference. Tax deactivation is blocked while any active service still references it; deactivate or reassign dependent services first. 

## MVP-10 tax rate

```json
{
  "name":"Test rate",
  "treatment":"TAXABLE",
  "gstPercent":"18.00",
  "effectiveFrom":"2026-04-01",
  "effectiveTo":null
}
```

| Field | Validation |
|---|---|
| name | required non-empty text max 150, unique case-insensitively |
| treatment | TAXABLE / EXEMPT / NIL_RATED / ZERO_RATED / NON_GST |
| gstPercent | decimal string 0–100, max 6 fractional digits; all non-TAXABLE treatments must be zero |
| effectiveFrom | required valid date, year 1000–9999 |
| effectiveTo | null or valid date on/after effectiveFrom |

Response gstPercent has six fractional digits. New names are required when maintaining separately named rate configurations. No statutory tax rates are supplied by this migration. Dates are stored for later invoice-date validation; no assumption of zero-rating or export eligibility.

## Frontend alignment for Rizwan

The earlier Masters preview from 17 December uses the customer fields name/contact/address/country/state/pin/gstType, service fields code/description/category/sac/rate/taxCode, and tax fields name/treatment/gstPercent/effectiveFrom/effectiveTo. Preserve the existing UI and map fields at the API boundary:

- Send uppercase machine tokens for GST type, tax treatment and service category. Keep readable labels in the UI.
- Convert country names to two-letter country codes. Keep PIN, SAC, GSTIN and identifier values as strings.
- Convert dueDays input to an integer, and nullable text/date selections to null. For blank due days, explicitly choose a UI default (candidate default 0); do not send an empty string.
- Replace free-text taxCode with taxRateId selected from the tax rates API. An empty selection maps to null.
- Send rate and gstPercent as decimal strings; existing two-decimal UI limits can remain if desired, but server accepts the approved storage precision of six.
- Use direct data from POST, PUT and GET-by-ID. List response data is an array with meta.pagination. Omit id, customerCode, active and timestamps from create/update bodies.
- Use PATCH /:id/status for activate/deactivate. Do not remove database rows from the application.
- Use existing API client, CSRF and retry behavior. No production mock data or browser-memory persistence after integration.

## Persistence and consistency

Migration 0004 creates customers, tax_rates and services with InnoDB, foreign key and unique/check constraints. The service tax FK restricts deletion. No changes to P02/P03 migrations. Writes and redacted audit records are in one transaction. Tax eligibility checks lock relevant rows; database lock conflicts return 409. Master updates use complete PUT replacement and row locking; no version precondition is required for these non-issued master records. Later invoice/payment phases must implement their approved financial versioning and immutable snapshots.

Technical decisions confirmed at NEXT-002 (19 December 2026): customer and tax-rate name uniqueness is required for the MVP (O-3); generated immutable `CUS-<UUID>` customer code; optional nullable service category; nullable `taxRateId` (null means no default tax, not zero tax); uppercase machine-token enums and `YYYY-MM-DD` date-only strings. The frontend alignment mapping above is the approved NEXT-004 implementation specification; P04 frontend source remains to be built.
