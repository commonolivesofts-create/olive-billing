# Payments and adjustment notes — Package 03 (P10–P11, MVP-24–27)

Implementation handoff. Base /api/v1/invoices/:id. The existing session, application origin, JSON media type, CSRF and private/no-store policies apply. All IDs are strings. All successful JSON responses use the existing success/message/data/requestId envelope; errors use existing validation (422), conflict (409), not found (404), version (412), authentication (401) and CSRF (403) responses. Dates YYYY-MM-DD, calendar date in Asia/Kolkata. Money is a decimal string, maximum 14 whole digits on input, 2 decimal digits. Do not calculate authoritative balances or taxes in the UI.

## Receipts

| Method | Path relative to invoice | Response data |
|---|---|---|
| GET | /payments | {payments: Payment[], settlement: Settlement} |
| POST | /payments | 201 {payment, settlement}; same requestKey and identical request replay returns existing row |
| POST | /payments/:paymentId/reverse | 200 {payment, settlement} |

Receipt:
```json
{"requestKey":"00000000-0000-4000-8000-000000000001","receiptDate":"2026-12-23","receivedAmount":"100.00","tdsAmount":"10.00","receivedInr":null,"paymentMode":"BANK_TRANSFER","reference":"TEST reference","notes":null}
```
Generate a fresh UUID for each intended receipt, keep it on retry. Reusing it with changed fields or invoice conflicts. Payment mode BANK_TRANSFER/CASH/CHEQUE/UPI/CARD/OTHER. Reference nullable up to 200, notes nullable up to 2000. Amount plus TDS must be positive, cannot exceed balance, no advances/refunds. INR receipts use receivedInr=null; foreign receipt requires actual positive INR, with invoice-currency receipt controlling balance. TDS is recorded only for INR, with nonempty evidence reference. Foreign TDS and owner/CA decisions on evidence/refunds remain pending. No automatic statutory deduction calculation. Receipt date cannot precede invoice or be future. Reversal body {"reversalDate":"2026-12-23","reason":"Entered in error"}; date cannot precede receipt or be future. Reversal preserves all original fields; repeated reversal conflicts. Payment response fields: id, invoiceId, receiptDate, receivedAmount, tdsAmount, receivedInr, paymentMode, reference, notes, status ACTIVE/REVERSED, reversalDate, reversalReason, reversedAt, createdAt, requestKey.

Settlement fields: creditTotal, debitTotal, receivedTotal, tdsTotal, balance (null outside ISSUED), paymentStatus (UNPAID/PARTIAL/PAID/NOT_APPLICABLE), overdue boolean. Balance = invoice grandTotal + issued debit notes - issued credit notes - active receipts - active TDS. Partial means positive remaining balance and active receipt/TDS. Fully credited balance is PAID (settled, not necessarily cash paid). Overdue means issued, positive balance, due date before today's IST date. Invoice detail and paginated invoice list expose these fields. List paymentStatus filter supports all four values.

## Credit/debit notes

| Method | Relative path | Response |
|---|---|---|
| GET | /notes | 200 note array |
| POST | /notes/preview | 200 lines, taxableTotal, taxTotal, total |
| POST | /notes | 201 note with ETag |
| GET | /notes/:noteId | 200 note with ETag |
| PUT | /notes/:noteId | 200 note with ETag; If-Match required |
| POST | /notes/:noteId/issue | 200 note with ETag; If-Match required for first issue; {} body |
| POST | /notes/:noteId/irn | 200 note with ETag; existing invoice IRN body, If-Match |
| GET | /notes/:noteId/pdf?download=1 | PDF; issued only, private/no-store |
| GET | /notes/:noteId/emails | 200 email history |
| POST | /notes/:noteId/emails | existing invoice email body and outcomes |
| POST | /notes/:noteId/emails/:key/reconcile | existing reconciliation body and outcomes |

Draft input:
```json
{"type":"CREDIT","noteDate":"2026-12-23","reason":"TEST adjustment","lines":[{"invoiceLineId":"1","quantity":null,"taxableAmount":"20.00","adjustTax":true}]}
```
type CREDIT/DEBIT; reason required 1–500 chars. 1–100 unique original invoice lines. Provide exactly one quantity (positive, up to 6 decimals) or positive taxableAmount; adjustTax true uses proportional original persisted tax components, false adjusts taxable value without tax. Quantity uses original discounted taxable amount per unit. No new rate entered. Tax-only adjustment and new service lines excluded pending explicit rules. Cumulative credits may not exceed original quantity, taxable amount or component taxes and may not exceed current outstanding. Debit increases outstanding. Historic invoice is never edited. No cancellation/reversal of issued correction notes in this MVP scope; further authorized correction needed. Pending IRN note blocks new receipts and other note issuance until release (receipt reversal increases balance and is allowed). Invoice cancellation blocks active payments or numbered notes. No automatic refund or credit against paid invoices.

Note detail: id, invoiceId, type, noteNo (null in draft), noteDate, financialYear, reason, currency, status DRAFT/PENDING_IRN/ISSUED, version, taxableTotal, taxTotal, total, input, snapshot, issuedAt, createdAt, irn, lines. Lines: id, invoiceLineId, description, sacCode, quantity, gstRate, taxableAmount, cgstAmount, sgstUtgstAmount, igstAmount, lineTotal. Preview has calculation lines plus input fields, before persistence.

Drafts consume no number. Issue serializes by parent invoice, rechecks balances, lines, settings and series. CREDIT_NOTE/DEBIT_NOTE independent FY sequence and distinct configured prefixes, existing 16-character formatting and starting/padding rules. Issuance replay returns same note; issued immutable. Snapshot includes original invoice number/date, original seller/buyer/bank and original FX rate/date plus current approved numbering and note IRN policy. Note INR equivalent uses historical original FX until owner/CA confirms alternative. Pending IRN notes cannot produce final PDF/email, and are not included in settled balance. Manual signed QR verifies CRN or DBN type using existing configured official IRP key; external provider fixture/CA approval remains required. PDF persisted under note-specific owner and verified by SHA-256 before retrieval. Email delivery uses existing TLS SMTP settings and durable globally unique delivery key, private PDF attachment and history. Actual SMTP/IRP acceptance remains external; no production send inferred from tests.

## Authorization and validation

TEST migration 0007 is additive except nullable document-owner columns and new exclusive-owner constraints; existing invoice rows keep their invoice IDs. No historical migration edited. Runtime grants are table-specific. Keep TEST separated from development/production. This package has no dependency changes and no frontend file changes. Browser integration, live MariaDB acceptance and business owner decisions must be completed before release.
