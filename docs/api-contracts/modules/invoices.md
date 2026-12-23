# Package 01 Invoice API contract — implementation v0.2.0 (P05–P07)
Baseline a0ffd5f; backend implementation handoff for Shahid/Rizwan. Supersedes v0.1 draft and both partial ZIPs. Acceptance remains pending joint live TEST verification. Owner/CA approval of real-world tax settings, historical numbering and IRP provider/key remains required; no automatic external portal integration.

## Common
Base `/api/v1/invoices`. Active session on every request; CSRF token and trusted origin/media type on all POST/PUT. Private/no-store. Standard project envelope. IDs are decimal strings; amounts are decimal strings; dates ISO. Detail/create/update/issue/cancel/IRN have ETag `"version"`; PUT, first issue, IRN and cancel require `If-Match`. Stale/missing version 412; invalid schema 422; business conflict 409; session 401; CSRF/origin 403. No client mutation automatic retries. JSON body limit 100 KB. No hard delete.

| Method | Path | Input | Data |
|---|---|---|---|
| GET | / | query below | summary array + meta.pagination |
| POST | /preview | draft object | {financialYear,lines,totals}, no persistence |
| POST | / | draft object | detail, 201 |
| GET | /:id | — | detail |
| PUT | /:id | entire draft object | detail |
| POST | /:id/duplicate | {invoiceDate,dueDate,fxRate,fxRateDate} (Package 02) | new one-time draft, 201 + ETag |
| POST | /:id/issue | {} | detail, repeat returns existing issuance without new number |
| POST | /:id/irn | IRP import object | detail |
| POST | /:id/cancel | {reason,cancellationReference:null or string} | detail |
| POST | /:id/pdf | {} | {id,sha256,url}, existing stored document reused |
| GET | /:id/pdf?download=1 | — | authenticated application/pdf; omit download for browser print preview |
| GET | /:id/emails | — | latest 100 delivery attempts |
| POST | /:id/emails | email object | {deliveryKey,status} |
| POST | /:id/emails/:key/reconcile | {status:"SENT" or "FAILED",reason} | {deliveryKey,status} |

List: page default 1; limit default 25 max 100; search literal customer/invoice/reference substring; customerId; dateFrom/dateTo inclusive; financialYear; status DRAFT/PENDING_IRN/ISSUED/CANCELLED; paymentStatus UNPAID/PARTIAL/PAID/NOT_APPLICABLE. Stable newest invoice date then id. Package 03 adds creditTotal, debitTotal, receivedTotal, tdsTotal, balance (nullable outside ISSUED), paymentStatus and overdue; see settlements.md.

## Draft request
```json
{
 "customerId":"1","documentType":"ONE_TIME","invoiceDate":"2026-12-23",
 "dueDate":"2027-01-22","poReference":null,"periodStart":null,"periodEnd":null,
 "currency":"INR","fxRate":null,"fxRateDate":null,"placeOfSupply":"Maharashtra",
 "taxTreatment":"NON_GST","bankAccountId":"1","notes":null,"terms":null,
 "lines":[{"serviceId":null,"description":"Consulting","sacCode":"998313","unit":"Hour","quantity":"2","unitRate":"100","discountAmount":"0","taxRateId":null}]
}
```
All listed keys required except fxRateDate defaults null. documentType ONE_TIME/BILLING_PERIOD; ordered period dates both present for billing period. Date due >= invoice date. INR requires null FX fields; foreign currency requires positive rate/date <= invoice date; currency matches customer/service. TaxTreatment NON_GST/DOMESTIC/LUT_WITHOUT_IGST/IGST_PAID. Bank required for issuance. Up to 100 lines subject to JSON limit; empty draft allowed. Description 1–2000, unit 1–50, SAC 4–6 digits or null; quantity max 12 integer/6 fractional digits positive, rate/discount max 14 integer/6 fractional digits nonnegative, discount <= gross. Active master references, effective tax date and selected tax master for GST. Unknown keys rejected. Registered-company NON_GST issue requires explicit active effective NON_GST rate per line.

Detail includes input fields, server id, invoiceNo null in DRAFT, status, version, financialYear, customerName, paymentStatus, lines with generated id/lineNo plus gstRate/subtotal/taxableAmount/cgstAmount/sgstUtgstAmount/igstAmount/lineTotal, totals object, immutable snapshot after issue, IRN summary when present, timestamps, cancel reason/reference. Preview returns same calculated values without IDs or numbering. Totals:
```json
{"subtotal":"200.00","discountTotal":"0.00","taxableTotal":"200.00","cgstTotal":"0.00","sgstUtgstTotal":"0.00","igstTotal":"0.00","roundOff":"0.00","grandTotal":"200.00","totalInr":"200.00"}
```
Exact 6-digit fixed point, half-up 2-digit line taxable amount and line tax, split total tax with first half rounded and remainder allocated to other half (deterministic odd-paisa handling); totals sum persisted line values, INR conversion half-up. No discretionary whole-rupee round-off. Domestic uses matching canonical full state names or numeric state codes and verified GSTIN state prefix, not free-text guessing. Export requires export customer and matching tax_settings treatment; LUT valid on invoice date. SEZ/custom place-of-supply exceptions blocked pending approved rules, not silently classified. Real statutory eligibility remains owner/CA responsibility.

## Issue / IRN / cancel
Issue locks invoice and current billing/sequence records in a single DB transaction. Uses P03 prefix/FY/padding (format PREFIX/YYYY-YY/number, <=16 characters). Existing history must agree with locked starting number/padding/prefix; draft/preview never allocate. Re-calculates against currently active masters, stores normalized lines, total and company/customer/bank/tax/billing snapshot, advances once; no cancellation number reuse. Confirm regulatory settings first (PENDING_CONFIRMATION blocks issuance). No edits to non-draft.

When irnApplicability is APPLICABLE, issue reserves number and yields PENDING_IRN; no final PDF or email. Import:
```json
{"irn":"<64 hex characters>","ackNo":"123456","ackAt":"2026-12-23T12:00:00Z","signedQr":"<signed RS256 QR token>","signedResponse":"<official signed response>","verifiedAgainstApprovedIrp":true}
```
Operator must verify actual IRP response/ack against invoice via approved process. Server separately verifies QR RSA signature with configured official PEM (`IRP_QR_PUBLIC_KEY_FILE` local env, no key bundled), then compares signed SellerGstin, BuyerGstin (URP when absent), DocNo, DocTyp INV, DocDt DD/MM/YYYY, Irn, TotInvVal (INR). Supported token mapping is JWT RS256 payload data object or JSON string; confirm against official provider fixture before enabling. Invalid/missing key, signature, claims or QR generation blocks release. Signed response and ack retained as operator-verified evidence; response itself is not independently signature-verified. QR generated directly from signed token, not arbitrary uploaded image. Applicable IRN cancellation requires externally verified cancellation/nonregistration reference. No portal call. Package 03 blocks invoice cancellation with active payments or numbered adjustment notes; see settlements.md.

## PDF and email
PDFKit A4 multipage document generated and SHA-256 stored atomically upon release; snapshot includes branding asset IDs (existing immutable asset store). Logo/signature supported, 2 MiB and 4-million-pixel image limit; bundled DejaVu font supports common Latin/English invoice content, not all writing systems. File served only through active session, private/no-store; cancelled and pending release cannot download or send. Browser print using inline PDF. No public file paths.

Email request:
```json
{"deliveryKey":"0f00e513-09a9-4ebc-b055-3704e77fc0da","to":"customer@example.invalid","cc":[],"subject":"Invoice","message":"Please find the invoice attached."}
```
Max 5 CC; subject <=200 no CR/LF, body <=5000. Uses saved P03 SMTP host/account and encrypted password; STARTTLS required or TLS, certificate verification enabled. PDF attached automatically; SENT means SMTP acceptance (not inbox delivery). FAILED is explicit refusal; UNKNOWN or PENDING requires manual provider reconciliation, no unsafe automatic retry. Same UUID with same payload returns original state; explicit resend uses fresh UUID. Reconciliation requires reason and provider evidence; pending attempts must be at least 5 minutes old. No send on invoice issue. Email password never returned.

## Acceptance gates
Automated TypeScript, build and regression evidence recorded in validation note. Live MariaDB migration, runtime grants, actual SMTP send, official IRP fixture/key, PDF visual review and Rizwan browser integration remain environment-dependent gates. This is backend source handoff, not production approval.

## Package 02 compatibility extension
The invoice detail and list include nullable billingPlanId and sourceInvoiceId. Recurring draft customer, currency, document type and service period are immutable via PUT; recurring drafts are generated through billing plans and cannot use /duplicate. One-time duplication creates a newly validated draft without copying invoice number or issued artifacts. See [Recurring Billing](billing-plans.md) for full contract. Existing Package 01 issuance/PDF/email behavior is unchanged.
