# Package 04 — Billing overview and customer billing history
Contract candidate v0.1.0 | 25 December 2026 | P12 / NEXT-013 / MVP-28–29

Baseline: Package 03 commit 02509c4dcde96e52645a858edeb4d9fdff672f28.
Source: approved docs/requirements/mvp-scope.md and requirement status register.
This is a new read-only module; no existing API contract is renamed or changed.
The interpretation details below require joint review before frontend acceptance.

## Common rules

All three endpoints are protected by the existing authenticated active-user session.
Use the existing browser session cookie and same-origin Vite proxy. GET requires no
CSRF header; ordinary login/logout and session audit continue as before.
JSON response: `{success:true,message:string,data:...,requestId:string}`.
Errors: existing JSON error envelope and request ID (401 unauthenticated, 422
invalid filters or export cap, 500 unexpected failure). All reports private/no-store.
No query can create invoices, generate drafts, allocate numbers, send mail, or
modify financial state. Existing migrations 0001–0007 and SELECT grants suffice.

IDs are decimal strings; dates YYYY-MM-DD; monetary amounts decimal strings with
two fractional digits, in the row's currency. Never aggregate across currencies.
Each report captures today's civil date in Asia/Kolkata once (`asOf`) and uses one
read-only consistent database snapshot. `asOf` is the business date, NOT a historical
valuation date: all balances reflect current active receipts and issued notes,
even when invoice-date, FY or period filters select old invoices.

### Query fields

| Query field | Dashboard | History | Export | Meaning |
|---|---|---|---|---|
| customerId | optional | optional | optional | Existing customer ID; omitted = all, including inactive historical customers |
| currency | optional | optional | optional | Three uppercase letters; no default currency restriction |
| dateFrom, dateTo | optional | optional | optional | Inclusive invoice date; dashboard plan sections use the relevant plan date, see below |
| financialYear | — | optional | optional | YYYY-YY, consecutive FY years (e.g. 2026-27) |
| periodFrom, periodTo | — | optional | optional | Inclusive service-period overlap (period_end >= periodFrom, period_start <= periodTo); null-period invoices excluded when either is supplied |
| status | — | optional | optional | DRAFT / PENDING_IRN / ISSUED / CANCELLED |
| paymentStatus | — | optional | optional | UNPAID / PARTIAL / PAID / NOT_APPLICABLE |
| page | default 1 | default 1 | rejected | Integer 1–1000000 |
| limit | default 25 | default 25 | rejected | Integer 1–100 |

Unknown parameters, wrong enumeration, invalid/reversed dates, invalid ID,
duplicate parameters and invalid pagination return 422. Both dates may be
omitted or used individually. No matching rows is success with empty arrays.

### Invoice row (same structure in dashboard and history)

`id, customerId, customerName, invoiceNo, documentType, financialYear,
invoiceDate, dueDate, periodStart, periodEnd, currency, status, grandTotal,
billingPlanId, billingPlanName, predecessorPlanId, sourceInvoiceId,
previousInvoiceReference, billingCycleId, scheduledDate, creditTotal,
debitTotal, receivedTotal, tdsTotal, balance, paymentStatus, overdue`.

Nullable: invoiceNo (draft), periodStart/periodEnd, plan/chain/cycle fields,
balance (non-issued). Issued/cancelled numbered documents use stored customer
snapshot name where present; otherwise current customer name.
Chain fields refer to existing invoice / plan / cycle IDs; open the original
document or plan using the existing APIs. One-time duplicates retain sourceInvoiceId.
Plan predecessor and previousInvoiceReference retain recurring continuity.
Adjustments, receipt history, PDFs and emails remain on their existing P10/P11
detail endpoints; no new receipt or note records are generated.

### Reconciliation

Only ISSUED invoices contribute monetary totals:
`outstanding = issuedTotal + debitTotal - creditTotal - receivedTotal - tdsTotal`.
* Count only ACTIVE receipts, in invoice currency (never sum received_inr with foreign currency).
* Count only ISSUED adjustments; exclude draft/pending IRN notes and reversed receipts.
* Non-issued invoices: balance null, paymentStatus NOT_APPLICABLE, no outstanding.
* Outstanding/unpaid list means issued balance > 0, including PARTIAL.
* Overdue means unpaid and due_date strictly before asOf. Due today is not overdue.
* PAID means fully settled; a full credit can result in PAID with zero cash.
  Preserve Package 03 payment-status semantics: nonzero balance plus cash/TDS > 0
  is PARTIAL; otherwise UNPAID. Credit-only partial settlement is UNPAID per P03.
* receivedTotal is actual paid cash; tdsTotal and credits are separate non-cash
  settlement fields. Negative issued balance fails closed (reconcile data; no silent clamping).
* Currency summaries cover **all matching rows**, independently of pagination;
  no all-currency money total. An empty result has an empty currencySummary, not
  invented zero-valued currencies.

Each currency summary includes currency, invoiceCount, draftCount, dueDraftCount,
issuedCount, unpaidCount (includes partial), overdueCount, paidCount,
issuedTotal, debitTotal, creditTotal, receivedTotal, tdsTotal, outstandingTotal,
overdueTotal. Counts are integers. Money totals are decimal strings.

Each page uses `{items:[],pagination:{page,limit,totalRecords,totalPages,
hasNextPage,hasPreviousPage}}`; zero matching records -> totalPages 0.
Invoices ordered invoiceDate DESC, numeric ID DESC. Plan lists ordered relevant
date ASC, numeric ID ASC. Dashboard uses the same page/limit for each section,
with each section's independent pagination; frontend can request another page
and render just the target section.

## GET /api/v1/reports/dashboard

MVP-28. Example: `?customerId=8&currency=INR&dateFrom=2026-12-01&dateTo=2026-12-31&limit=25`.

Response data:
* asOf, currencySummary
* upcomingRenewals: page of finite-end ACTIVE, PAUSED or COMPLETED plans
  ending today or later; excludes already RENEWED/open-ended plans. If
  dateTo omitted, default horizon is 30 days after max(today,dateFrom).
  The dateFrom/dateTo filter applies to end_date. This is an expiry reminder,
  not a promise that renewal is permitted; existing renewal workflow guards apply.
* dueBillingPlans: separate page of ACTIVE plans whose oldest ungenerated
  next_bill_date is on or before asOf; date filters apply to next_bill_date.
  This is a reminder only, not an attempt to generate any draft.
* dueDrafts: DRAFT invoices whose invoice_date is on or before asOf. This is
  the review/issuance queue, not the invoice's payment due_date; no numbering.
* issuedInvoices: ISSUED invoices in the date/customer/currency filter.
* unpaidInvoices: ISSUED invoices with positive outstanding in the filter.
* overdueInvoices: same as unpaid but due_date before asOf.

Each plan row supplies id, customerId, customerName, name, status, currency,
startDate, endDate, nextPeriodStart, nextBillDate, predecessorPlanId.
The invoice-date filter applies to all invoice sections and currencySummary;
the equivalent relevant plan-date filter applies to the two plan sections.
The lists can overlap (overdue is a subset of unpaid, which is a subset of issued).
Do not sum their counts together as if disjoint.

## GET /api/v1/reports/customer-history

MVP-29. Example: `?customerId=8&financialYear=2026-27&periodFrom=2026-04-01&periodTo=2026-12-31&currency=INR`.
data contains asOf, currencySummary, items, pagination. Include every matching
document status by default, including draft/cancelled history, with balances
only for issued. Filter by customer ID, FY, service-period overlap, status,
currency and optional invoice date/payment status.

## GET /api/v1/reports/customer-history/export

Same filters, same order and same invoice columns as history. Not a PDF/XLSX.
Exports all matching rows up to 10,000, ignoring no filters and accepting no
pagination. More than 10,000 yields 422 with instructions to narrow filters;
never returns a partial file. Zero rows returns header only.
HTTP 200 `text/csv; charset=utf-8`, attachment filename
`customer-billing-history.csv`, UTF-8 BOM, CRLF, quoted values, escaped quotes;
formula-like values are prefixed with an apostrophe to prevent spreadsheet
formula interpretation. For large numeric IDs import CSV columns as text to
preserve exact identifiers (spreadsheets may otherwise round them).
Download with browser credentials and same-origin URL; do not cache.
CSV export is an invoice list, not a statutory tax or general ledger report.

## Acceptance gates

Review proposed 30-day renewal horizon, due-draft definition, current-balance
semantics and CSV cap with owner + frontend developer. Existing approved P03
financial rules are unchanged. Real MariaDB validation requires owner approval;
frontend wiring and browser verification follow contract review. No production
acceptance, SMTP, external IRP or CA policy approval is implied.
