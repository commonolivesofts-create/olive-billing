# Package 02 — Recurring Billing API (P08–P09, MVP-19–23)

Implementation handoff v0.1.0. Based on Package 01 commit 2bbd558929ad6797ceb413663f22801f566abac0 and approved MVP scope. Joint contract and live TEST acceptance remain pending. This contract does not resolve real-world tax/FX/statutory decisions or enable automatic production billing.

## Shared behavior

Base path: `/api/v1/billing-plans`. All endpoints require an active authenticated session. All POST/PUT operations require a valid session CSRF token, trusted origin and JSON content type. Private/no-store responses, standard success/error envelope, request ID, maximum JSON body 100 KB. No hard delete or automatic mutation retry. Decimal-string IDs and amounts; ISO civil dates (YYYY-MM-DD), timestamps UTC. Plan detail/create/update/pause/resume/renew set ETag `"version"`. Plan updates, lifecycle actions, first generation and renewal require exact `If-Match`. A repeated request for an already generated period returns its existing cycle before checking the version; it never advances the current period.

| Method | Relative path | Request | Success data |
|---|---|---|---|
| GET | / | List filters | Plan summary array + meta.pagination |
| POST | / | Full plan object | Plan detail, 201 |
| GET | /upcoming | List filters (forced ACTIVE) | Due plan summary array + meta.pagination |
| GET | /:id | — | Plan detail with service lines and successor ID |
| PUT | /:id | Full plan object | Updated detail, 200 |
| GET | /:id/schedule | through, cursor, limit | {periods,nextCursor} projected ungenerated calendar |
| GET | /:id/cycles | page, limit, periodFrom, periodTo, invoiceStatus | Cycle array + meta.pagination |
| GET | /:id/events | page, limit | Event array + meta.pagination |
| POST | /:id/generate | Generation input | Cycle object, 201 first / 200 replay |
| POST | /:id/pause | Lifecycle input | Paused detail |
| POST | /:id/resume | Lifecycle input | Active detail |
| POST | /:id/renew | Renewal input | New linked plan detail, 201 |

Standard envelope: `{"success":true,"message":"...","data":...,"requestId":"..."}`. List endpoints include `meta.pagination` with page, limit, totalRecords, totalPages, hasNextPage, hasPreviousPage. Errors: 401 UNAUTHENTICATED, 403 CSRF_INVALID/FORBIDDEN, 415 BAD_REQUEST for incorrect media type, 422 VALIDATION_ERROR for invalid fields or explicit generation inputs, 404 NOT_FOUND for absent plan, 409 INVALID_STATUS for invalid transitions or a known invoice preparation failure, and 412 VERSION_CONFLICT for stale/missing expected version. Unexpected DB failures are standard 500; no SQL/details are exposed.

## Plan request (MVP-19–20)

```json
{
  "active": true,
  "customerId": "1",
  "name": "Annual software support",
  "contractRef": "PO-2026-01",
  "startDate": "2026-12-01",
  "endDate": "2027-11-30",
  "frequency": "MONTHLY",
  "billingTiming": "ADVANCE",
  "currency": "INR",
  "dueDays": 30,
  "taxTreatment": "NON_GST",
  "placeOfSupply": null,
  "bankAccountId": null,
  "previousInvoiceReference": null,
  "lines": [
    {"serviceId":null,"description":"Monthly support","sacCode":null,"unit":"Month","quantity":"1","unitRate":"10000","discountAmount":"0","taxRateId":null}
  ]
}
```

`active` defaults true; all other fields required, nullable only as shown. Active=false creates a paused plan. Name and contract/previous reference max 200 chars; ISO dates ordered; customer and service currency must match; active customer/service/tax IDs required when selected; bank optional in draft, required for final invoice issue as in Package 01. Frequency MONTHLY/QUARTERLY/YEARLY; timing ADVANCE/ARREARS. dueDays 0–365, currency uppercase three characters. Tax treatment same as invoice contract (NON_GST, DOMESTIC, LUT_WITHOUT_IGST, IGST_PAID), GST plan requires selected tax rate per line. 1–40 lines, same quantity/rate/discount/SAC/unit limits as invoice lines, server-authoritative validation/calculation. Do not submit total or schedule fields. Customer/tax/service effectiveness and company tax configuration are checked again at actual generation and invoice issuance. No inferred tax classification or FX quote.

Plan summary fields: id, version, customerId, customerName, name, contractRef, startDate, endDate, anchorDate, frequency, billingTiming, nextPeriodStart, nextPeriodEnd, nextBillDate, nextPeriodPartial, currency, dueDays, taxTreatment, placeOfSupply, bankAccountId, status, active, predecessorPlanId, previousInvoiceReference, nextCycleFailed, createdAt, updatedAt. Detail also has successorPlanId and lines (the template fields). status ACTIVE/PAUSED/COMPLETED/RENEWED; active is derived. Terminal plans have null next dates. Plan edits require no generated cycles. If first cycle failed, its calendar, customer and currency stay locked, but an unused template can be corrected. Used plan templates cannot be overwritten; renew for rate/contract changes. Change active state only using pause/resume.

## Calendar and generation (MVP-21)

**Implemented conservative policy, subject to owner review before real billing**:
- Billing business date is Asia/Kolkata; civil arithmetic is UTC-calendar based to eliminate machine timezone drift.
- First period starts on startDate; anchor persists. Monthly/quarterly/yearly boundaries use original day, not previous clamped day; if original date is last day of its month, preserve month-end. A period ends on the day before the next boundary, inclusive. Final endDate caps last period. ADVANCE due date is period start; ARREARS due date is inclusive period end. No special holiday/business-day roll.
- List filters: page default 1; limit default 25 max 100; search literal plan/customer/contract substring; customerId; status (ACTIVE, PAUSED, COMPLETED, RENEWED, all default); dueFrom and dueTo inclusive on the oldest ungenerated next billing date. Upcoming forces ACTIVE and defaults dueTo to today (include overdue). Pass later dueTo for future horizon.
- Schedule projection returns ungenerated periods from the oldest real cursor (or a valid later cursor supplied only for read pagination) through `through` scheduled date (default today+90 days). Each period has periodStart, periodEnd, scheduledDate, nextPeriodStart, partial, due, canGenerate, requiresReview. Only oldest due active period canGenerate. No rows created by projection. The nextCursor is null when the horizon is exhausted; otherwise send it as cursor with same horizon.
- Generate/retry one oldest due period. Request periodStart is explicit; retries for that same period return its original generated invoice. Failed draft preparation retains a FAILED cycle and safe lastError; cursor stays unchanged. Unknown transaction/commit failure is not converted to a successful result. For uncertain outcomes refresh chain before retry; uniqueness and locked plan prevent duplicate.
- Draft date is actual generation date, not silently backdated; dueDate adds plan dueDays. Generated lines reuse Package 01's calculation/preparation and latest valid masters. No invoice number, IRN, PDF, email, payment, or release is triggered. Re-fetch plan after generation to obtain updated cursor/version.
- No automatic proration: partial final period requires an explicit confirmPartialFullRate on manual generation. User may edit draft lines to approved prorated amounts before issuing. Automatic generation skips partial periods/foreign currency. For non-INR manual generation, supply positive rate and FX date no later than invoice date; INR requires both null. No rate fetch or prediction.
- Automatic worker present; disabled by default. When explicitly enabled by operator with RECURRING_AUTO_DRAFTS=1 it checks migration readiness, polls every 60 seconds, processes at most 20 oldest due active full INR plans per pass (one cycle per plan), does not overlap its own polls, skips previously FAILED cycles for manual review and uses the same locked transaction. Multiple server processes are protected by DB uniqueness/locks, not in-memory deduplication. Do not enable for real records until scheduling policy and rollout are accepted.

Generation input:
```json
{"periodStart":"2026-12-01","fxRate":null,"fxRateDate":null,"confirmPartialFullRate":false}
```
Only periodStart required; FX and confirmation defaults as shown. Cycle response fields: id, billingPlanId, periodStart, periodEnd, scheduledDate, invoiceId (null if FAILED), invoiceNo, invoiceStatus, status (FAILED/GENERATED), generatedAt, lastError. List cycle filters are inclusive period overlap and optional invoiceStatus (DRAFT/PENDING_IRN/ISSUED/CANCELLED), newest period first. Inspect FAILED records via unfiltered invoiceStatus.

## Invoice chain and one-time duplicate (MVP-22)

Invoice detail and list add nullable billingPlanId and sourceInvoiceId. Recurring draft is linked to its plan and the most recently generated invoice on that plan (or predecessor plan on first renewed cycle). Invoice dates/customer/tax/service data are validated by existing P05 code. Recurring customer, currency, document type, periodStart and periodEnd cannot be changed using invoice PUT; editable draft line data and other permitted invoice fields remain available. Historical invoice numbering, snapshots and issued/cancelled status remain unchanged. Open invoice using existing GET /api/v1/invoices/:id; PDF only for ISSUED via existing PDF route. Payment links must remain disabled until P10 payment support is implemented.

Additional invoice endpoint: POST /api/v1/invoices/:id/duplicate following same auth/CSRF/no-store rules. Body contains invoiceDate, dueDate, fxRate and fxRateDate (nullable FX). Copies one-time invoice input lines and references to a new one-time DRAFT, with sourceInvoiceId set and billingPlanId null. Revalidates current masters and calculates afresh, does not copy invoice number, issuance, payment, PDF, email or IRN. Recurring invoices cannot be duplicated outside the plan. Returns 201, new detail and ETag. Deliberate new-draft command; do not automatically retry on uncertainty.

## Lifecycle (MVP-23)

Pause/resume body:
```json
{"effectiveDate":"2026-12-23","reason":"Customer requested temporary hold"}
```
Effective date must equal current business date. Reason 1–500 characters. Pause ACTIVE -> PAUSED and resume PAUSED -> ACTIVE. No cursor advancement, deletion, silent skipped period or missed-cycle reset during pause. On resume missed periods remain due; oldest first. Future/backdated lifecycle transitions are not enabled; confirm desired scheduling policy before extending.

Renew body: `{effectiveDate,reason,plan:<complete new plan object>}`. Requires at least one generated predecessor invoice and no previous renewal. New plan startDate and effectiveDate must equal old nextPeriodStart, or day after completed predecessor endDate. Same customer/currency; new terms, duration, schedule and line rates are allowed. Predecessor becomes RENEWED, ends one day before successor starts, retains cycles/invoices/events; any failed ungenerated predecessor cycle remains historical, covered from same start in successor. No gaps, overlapping generated coverage, rate overwrite or retrospective changes; version and unique predecessor enforce one successor. A never-used plan should be edited instead. Event history records actor (null for automatic system action), action, effectiveDate, reason, relatedPlanId, createdAt.

## Verification and dependencies

Migration 0006 adds billing_plans, billing_plan_lines, billing_cycles, billing_plan_events and foreign key/unique plan-period on invoices. Runtime grants in server/scripts/package02/grants-test.sql are TEST-only. No dependency or lockfile changes. TEST verifier creates synthetic plans and drafts, tests concurrent duplicate handling, failed-cycle recovery and renewal, and retains inactive/completed fixtures; it does not allocate invoice numbers or send email. Windows MariaDB and browser acceptance must be recorded after actual execution. External SMTP/IRP remain Package 01 acceptance gates; payments/credit/debit notes remain Package 03. No production approval implied.
