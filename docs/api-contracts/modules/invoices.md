# P05 Invoicing API contract v0.1.0-draft (for owner review, NOT APPROVED)

Status: **draft only, 19 December 2026**. No P05 implementation, migration, or contract approval is implied. Owners: Rizwan (frontend), Shahid backend agent (backend), owner/CA for business rules. Source scope: approved MVP-11, MVP-12, MVP-13 and MVP-14 in `docs/requirements/mvp-scope.md` and `docs/database/data-dictionary.md`. Endpoint paths, enum tokens, and validation rules below are proposed shapes only where marked; any field or behavior marked `TBD` requires owner/CA approval before implementation. Do not use this draft as production or integration authority.

## Scope boundary

- **In P05:** invoice list/search (MVP-11); draft header create/edit (MVP-12); draft service lines (MVP-13); server-authoritative totals and preview for domestic, non-GST and approved export cases (MVP-14).
- **Out of P05:** final FY numbering and issuance, immutable issued snapshots, cancellation (MVP-15); IRN/IRP (MVP-16); PDF storage/render/print and email delivery (MVP-17/18); billing plans and recurring cycles (MVP-19–23); payments and reconciliation (MVP-24/25); credit/debit notes (MVP-26/27); dashboards (MVP-28/29).
- **Non-allocating drafts:** saving or previewing a draft must never allocate an invoice number. `invoiceNo` remains null/unassigned for P05 drafts; final numbering belongs to P06 after approval.

## Proposed endpoint inventory

Base path proposed for approval: `/api/v1/invoices`. All endpoints require an active P02 session. All mutation requests require the session CSRF token, trusted browser origin where sent, and `Content-Type: application/json`. Protected responses use `Cache-Control: private, no-store`. Standard envelopes, decimal strings, string IDs and UTC timestamps follow `docs/api-contracts/api-standards.md`.

| Method | Path | Purpose | Success |
|---|---|---|---|
| GET | `/api/v1/invoices` | List/search/filter invoices | 200, array + `meta.pagination` |
| GET | `/api/v1/invoices/:id` | Read draft/detail with lines and totals | 200, direct invoice object + `ETag` |
| POST | `/api/v1/invoices` | Create a draft header with optional lines | 201, direct invoice object |
| PUT | `/api/v1/invoices/:id` | Replace an editable draft header and lines atomically | 200, direct invoice object, new `ETag` |
| POST | `/api/v1/invoices/preview` | Stateless server calculation for draft preview; no persistence | 200, calculated object |

No delete, discard, issue, cancel, payment or note endpoint is included in P05. No separate line mutation endpoints are proposed; header and lines are saved together transactionally. Whether `preview` requires CSRF (it performs no write) and whether `If-Match` is required or optional on PUT are `TBD`.

## Authentication, concurrency and errors

Reuse the shared P04/P03 behavior: inactive/missing session 401; invalid CSRF or untrusted origin 403; malformed JSON/body limits, media type 415 and schema failures 422 per API standards; unknown ID 404; rate limit 429; unexpected failure 500 with safe message. Financial preconditions:

- Mutable draft reads provide `ETag`; proposed PUT uses `If-Match` and returns 412 `VERSION_CONFLICT` when stale. Exact ETag representation/version column is `TBD`.
- Draft totals are always computed on the server from stored/request line inputs; client-supplied totals are rejected/ignored according to final validation decision.
- No automatic mutation retries in clients. Request idempotency for draft POST/PUT is `TBD` (idempotency is mandated for issuance in P06, not yet specified for P05 drafts).

## Invoice write object (POST / PUT)

Fields are derived from `invoices`; exact nullability and enum tokens marked `TBD` need approval.

```json
{
  "customerId": "1",
  "billingPlanId": null,
  "sourceInvoiceId": null,
  "documentType": "<TBD>",
  "invoiceDate": "2026-12-19",
  "dueDate": "2027-01-18",
  "poReference": null,
  "periodStart": null,
  "periodEnd": null,
  "currency": "INR",
  "fxRate": null,
  "placeOfSupply": "<TBD>",
  "taxTreatment": "<TBD>",
  "bankAccountId": null,
  "notes": null,
  "terms": null,
  "lines": []
}
```

| Field | Contract status |
|---|---|
| customerId | Required string ID referencing existing customer; treatment of inactive customer/deleted master `TBD` |
| billingPlanId / sourceInvoiceId | Nullable string IDs for future plan/source links; whether accepted/validated in P05 before P08/P06 `TBD` |
| documentType | `TBD` enum token list for one-time versus billing-period invoice |
| invoiceDate, dueDate | Required valid `YYYY-MM-DD`; whether dueDate may be before invoiceDate and defaulting from customer `dueDays` are `TBD` |
| poReference, notes, terms | Nullable text; max lengths/requiredness `TBD` |
| periodStart, periodEnd | Nullable dates; whether required for billing-period type and valid ordering `TBD` |
| currency | Three-letter uppercase currency; allowed list and relationship to customer currency `TBD` |
| fxRate | Nullable decimal string; required/optional rules and source/precision `TBD` |
| placeOfSupply | `TBD`: representation (state/country code or fixed enum) and validation rules pending owner/CA |
| taxTreatment | `TBD`: approved GST/export/non-GST token list and eligibility rules pending owner/CA |
| bankAccountId | Nullable string ID referencing bank; whether required, default-bank fallback, and snapshot timing `TBD` |
| lines | Array of service-line write objects; whether a draft may contain zero lines `TBD` |

`financialYear` is derivable from invoiceDate or supplied per approved numbering rules (`TBD` in P05). Read-only response fields include `id`, `invoiceNo` (null for draft), `status`, computed totals, timestamps and any version/`ETag` metadata; writes must not accept them.

## Service-line write object

Fields derive from `invoice_lines`; server-derived amounts are read-only.

```json
{
  "serviceId": null,
  "description": "Consulting services",
  "sacCode": "998313",
  "unit": "Hour",
  "quantity": "2.000000",
  "unitRate": "1000.000000",
  "discountAmount": "0.000000",
  "gstRate": "18.000000"
}
```

| Field | Contract status |
|---|---|
| serviceId | Nullable string ID on existing service; whether required/optional and snapshot behavior `TBD` |
| description, sacCode, unit | Required/nullable and lengths follow approved line form; service-default copy rules `TBD` |
| quantity, unitRate, discountAmount | Decimal strings, no scientific notation; allowed ranges/precision and negative/zero rules `TBD` (storage baseline: DECIMAL(20,6) money, DECIMAL(18,6) quantity) |
| gstRate / tax-rate link | `TBD`: how selected tax rate maps to stored `gst_rate`, effective-date validation, treatment overrides and rounding scale; tax rate ID versus percentage must be finalized |
| id, lineNo, taxableAmount, cgstAmount, sgstUtgstAmount, igstAmount, lineTotal | Response-only/server-derived; line ordering and whether client may send existing line IDs on PUT `TBD` |

## Response shape and totals

Example shape only; all monetary values are decimal strings, exact scale pending rounding approval:

```json
{
  "id": "1",
  "invoiceNo": null,
  "customerId": "1",
  "documentType": "<TBD>",
  "financialYear": "<TBD>",
  "invoiceDate": "2026-12-19",
  "dueDate": "2027-01-18",
  "currency": "INR",
  "fxRate": null,
  "placeOfSupply": "<TBD>",
  "taxTreatment": "<TBD>",
  "bankAccountId": null,
  "status": "DRAFT",
  "lines": [],
  "subtotal": "0.000000",
  "discountTotal": "0.000000",
  "taxableTotal": "0.000000",
  "cgstTotal": "0.000000",
  "sgstUtgstTotal": "0.000000",
  "igstTotal": "0.000000",
  "roundOff": "0.000000",
  "grandTotal": "0.000000",
  "totalInr": "0.000000",
  "createdAt": "<UTC ISO>",
  "updatedAt": "<UTC ISO>"
}
```

`status: "DRAFT"` is proposed for P05; complete status enum and transitions belong with P06 approval. Server calculation of subtotal, discounts, taxable value, CGST/SGST/UTGST/IGST split, round-off, grand total and `totalInr` follows approved decision register items only. Preview returns the same calculated line/invoice fields without creating a record; whether preview persists nothing and whether it accepts unsaved master references follow final validation rules.

## List, search and pagination (MVP-11)

Proposed query parameters; exact allowlist and sorting are `TBD`:

| Query | Draft contract |
|---|---|
| page / limit | Standard pagination: page >= 1, limit 1–100, default 25 |
| search | Trimmed literal substring against invoice number/customer name/reference as approved |
| customerId | Optional string ID filter |
| dateFrom / dateTo | Optional ISO dates; inclusive/exclusive behavior and invoice-vs-due date field `TBD` |
| financialYear | Optional approved FY token format `TBD` |
| status | Optional document status; P05 has DRAFT only, future statuses `TBD` |
| paymentStatus | Optional filter; derivation values for P05/P10 `TBD` (no payment implementation exists yet) |
| sortBy / sortOrder | Allowlisted fields, stable ID tie-break; exact list `TBD` |

Array elements contain invoice summary fields with totals and status; `meta.pagination` uses the shared `{page,limit,totalRecords,totalPages,hasNextPage,hasPreviousPage}` shape. Empty result returns `[]` and `totalPages: 0`.

## Unresolved approvals required before implementation

| ID | Decision needed | Owner |
|---|---|---|
| P05-U01 | Company/owner GST registration, domestic CGST+SGST/UTGST vs IGST, non-GST and export/LUT applicability; place-of-supply representation and rules | Owner / CA |
| P05-U02 | FX rules: currencies supported, rate source/date, required vs optional, precision and `totalInr` computation | Owner / CA |
| P05-U03 | Rounding rules: per-line vs invoice level, tax split rounding, scale, half-up vs other mode, round-off sign and display | Owner / CA |
| P05-U04 | Tax-rate selection/effective-date validation, treatment overrides, service default inheritance and whether stored line tax is rate snapshot | Owner / CA |
| P05-U05 | Document type enum, period fields semantics, and whether billingPlanId/sourceInvoiceId are permitted in P05 before P06/P08 | Owner / backend |
| P05-U06 | Draft numbering/series preview behavior (must not allocate), financialYear derivation and invoice number fields displayed on drafts | Owner / backend |
| P05-U07 | Mapping/filter semantics for document status and payment status in P05 (including unknown future statuses) | Owner / backend |
| P05-U08 | Draft editing semantics: full replacement vs line IDs, zero-line drafts, delete/discard policy, inactive customer/rates/bank behavior | Owner / backend |
| P05-U09 | Concurrency/idempotency: ETag/version field and `If-Match` requirement, idempotency for draft create/update | Owner / backend |
| P05-U10 | Proposed endpoint path and preview CSRF validation, request limits and exact field nullability/enum tokens in this document | Owner / both |

## Explicitly not claimed

No P05 source, migration `0005`, schema/grant script, tests or frontend implementation exists from this draft. No business formula, statutory treatment or approval is invented here. Implementation starts only after the above decisions and contract are approved and Git/database authorization is granted.
