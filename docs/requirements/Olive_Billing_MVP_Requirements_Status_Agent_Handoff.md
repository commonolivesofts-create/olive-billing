# Olive Billing — MVP Requirement Register and Agent Execution Handoff

**Snapshot:** 19 December 2026  |  **Deadline:** 31 December 2026  |  **Scope authority:** `docs/requirements/mvp-scope.md` (29 approved requirements, 28 November 2026).

> This is a status-and-execution companion, **not** a replacement for the approved scope or proof of formal acceptance. Feature IDs (`MVP-XX.FYY`) below are tracking subdivisions of the existing approved requirements, not new scope approvals. The older roadmap/progress tracker dated 7 December contains historical statuses; use the newer confirmed results in this handoff for current implementation status. `DEVELOPMENT_PLAN.md` was read and reconciled on 19 December 2026; no `AGENTS.md`/`agent.md` exists at the repository root.

## 1. Status definitions

| Status | Meaning |
|---|---|
| Approved scope | Business requirement defined in approved MVP baseline. |
| BE built | Backend source exists; it does **not** imply integrated application acceptance. |
| FE UI built | Frontend UI reported implemented/tested; it does **not** imply live backend persistence. |
| TEST verified | Specific backend/API/database behavior passed local TEST verification. |
| Integration pending | FE-to-BE save/load/error path not fully verified. |
| Gate pending | Formal review, accounting rule, security or business sign-off outstanding. |
| Not implemented / not evidenced | No verified implementation evidence; do not infer completed from an empty checklist. |
| Accepted | Requires explicit owner approval supported by end-to-end evidence; **no P03/P04 full acceptance is claimed**. |

## 2. Current engineering checkpoint

| Phase | Scope | Implementation position | Remaining gate |
|---|---|---|---|
| P00 | Planning | Planning baseline approved | Preserve signed scope and decisions |
| P01 | Application foundation | Backend/frontend foundation implemented and regressed | Check FC-05 closure, reviewed merge and explicit formal acceptance |
| P02 | Authentication and security | Authentication operational in prior live P03/P04 TEST checks; 19 Dec read-only verification confirmed migration 0002 APPLIED, required auth tables and active TEST account id 1 (`integration.test@olive-billing.invalid`, no roles) | Reconcile complete P02 acceptance, security and integration closure; authenticated live login still requires owner-provided password/authorization; live frontend checklist not evidenced complete |
| P03 | Settings (MVP-03–07) | Backend committed `37c6dc6` / approved contract v0.2.0; migration 0003 applied to TEST per prior evidence; **19 Dec NEXT-003 backend hardening:** shared CSRF/origin/JSON parity, private/no-store headers, strict single-default and historical-reference bank guards, asset validation, readiness 0001-0004, and 22/22 server files / 232/232 tests passing locally. Frontend on `origin/feature/frontend-authentication` (`29f8133`) still has five **static, read-only** section components with field placeholders only — no forms, API calls, uploads, save or test-email. | NEXT-003 remaining: wire existing shells to APIs, replace read-only placeholders, browser E2E acceptance |
| P04 | Masters (MVP-08–10) | Backend commit `4d48499` on `feature/p04-backend` / approved contract v0.2.0; TEST 0004, least-privilege grants, live API checks passed per prior evidence; backend tests included in current 22/232 local server suite; readiness now covers 0004. **No P04 frontend code exists on any inspected local or remote branch**, including `origin/feature/frontend-authentication` at `29f8133`. | NEXT-004: build P04 frontend per contract, merged integration, browser E2E, explicit acceptance |
| P05 | Invoice drafts and calculations | Not implemented / not evidenced; backend P02-P04 dependencies verified. Draft API contract `docs/api-contracts/modules/invoices.md` v0.1.0-draft awaits owner review | Approve P05 contract and owner/CA tax/FX/rounding/numbering decisions; apply readiness SELECT grant; then implement/test MVP-11-14 |
| P06 | Issuance and IRN | Not evidenced as implemented | FY uniqueness, immutability, CA-confirmed IRN gating |
| P07 | Invoice PDF and email | Not evidenced as implemented | Private storage, branded PDF, delivery tracking |
| P08 | Recurring plan master | Not evidenced as implemented | Schedule and plan-line validation |
| P09 | Cycles, continuity and renewals | Not evidenced as implemented | Idempotent draft generation, missed-cycle recovery |
| P10 | Payments | Not evidenced as implemented | Decimal receipts, TDS, reversal, outstanding reconciliation |
| P11 | Credit/debit corrections | Not evidenced as implemented | Linked corrections, note PDF/IRN where required |
| P12 | Dashboard and history | Not evidenced as implemented | Cross-module reconciliation and exports |
| P13 | Production release | Not started | Full regression, security, backup/restore, UAT, approval and deployment |

**Evidence chronology:** P03 backend `feature/p03-backend` at `37c6dc6` implementation and `761595a` contract; migration 0003 applied to TEST per prior handoff; authenticated GET settings smoke checks passed per prior handoff. P04 backend `feature/p04-backend` commit `4d48499` (13 files) pushed; migration 0004 applied, restricted grants command returned no error, TEST script `scripts/p04/verify-test.ps1` reported PASS for authentication, customers, taxes, services and status logic per prior handoff. **19 December 2026 independent re-verification:** server `npm run typecheck`, `npm run build`, and `node --env-file=.env.test node_modules/vitest/vitest.mjs run` passed **19/19 test files, 188/188 tests** (subsequent hardening suite passed **22/22 files, 232/232 tests**); client `npm run typecheck`, `npm run build`, and `npm test` passed **10/10 test files, 237/237 tests**. **NEXT-002 branch inspection:** fetched `origin/feature/frontend-authentication` at `29f8133` (17 Dec 2026), which contains five static P03 settings section components (`CompanyProfileSection`, `InvoiceSettingsSection`, `BankDetailsSection`, `GSTExportSection`, `EmailSettingsSection`) and a 449-line placeholder test. Every field is `readOnly`; there are no API modules, no save/upload/test-email actions and no P04 pages, routes or API modules on any inspected ref. The client 237/237 result was executed on `feature/p04-backend` and covers authentication/foundation plus the older five-tab placeholder; Rizwan’s `29f8133` branch tests were inspected but not executed in this audit. Do not substitute automated backend pass, static UI shells or unmerged branches for integrated acceptance. Neither P03 nor P04 is merged to `develop` in the inspected history.

**Progress representation:** 29/29 requirements have an approved definition. MVP-01–02 have implemented foundations with formal closure checks pending. MVP-03–10 (8 requirements) have backend implementations with automated tests passing; P03 HTTP/bank hardening tests and P04 backend tests pass, but P04 frontend is absent and P03 frontend remains static, so integrated business acceptance remains pending. MVP-11–29 (19 requirements) have no verified implementation. These are **counts of requirements by stage, not delivery percentages**; do not convert into a claimed percent complete because effort and dependencies differ.

## 3. Sequential feature and screen register

Each screen is an approved MVP screen or directly derived view/action within it. UI component names, new routes, and API design decisions are not approved solely because a tracking ID appears here.

### MVP-01 — Login | P02

- **Module:** Setup  
- **Screen / submodule:** Login  
- **Status:** Implemented; TEST-verified  
- **Approved feature:** Sign in, sign out and change password.  
- **Approved fields/actions:** Email, password, current password, new password.  
- **Database target:** `users`  
- **Status basis / gap:** P02 authentication used successfully by P03 and P04 live TEST checks. Formal P02 acceptance/merge status not established from supplied evidence.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-01.F01 | Sign in with email/password | Implemented; acceptance gate check pending |
| MVP-01.F02 | Sign out | Implemented; acceptance gate check pending |
| MVP-01.F03 | Change password | Implemented; acceptance gate check pending |
| MVP-01.F04 | Session and CSRF security | Implemented; acceptance gate check pending |

### MVP-02 — Application layout | P01

- **Module:** Setup  
- **Screen / submodule:** Application layout  
- **Status:** Implemented; formal closure unconfirmed  
- **Approved feature:** Sidebar, header and invoice-focused navigation.  
- **Approved fields/actions:** —  
- **Database target:** `—`  
- **Scope override:** horizontal main navigation, responsive layout; no permanent desktop sidebar.  
- **Status basis / gap:** P01 foundation and navigation technically verified in prior project records; FC-05 and explicit closure not evidenced as approved.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-02.F01 | Responsive application shell | Implemented; acceptance gate check pending |
| MVP-02.F02 | Horizontal main navigation (approved override) | Implemented; acceptance gate check pending |
| MVP-02.F03 | Header/navigation to invoicing and modules | Implemented; acceptance gate check pending |

### MVP-03 — Company profile form | P03

- **Module:** Company settings  
- **Screen / submodule:** Company profile form  
- **Status:** BE built; FE static read-only shells; integration pending
- **Approved feature:** Save one company, GST details and branding.  
- **Approved fields/actions:** Legal name, billing address, state, PIN, country, GSTIN, PAN, CIN, email, phone, logo, signature, GST registration status.  
- **Database target:** `company_settings`  
- **Status basis / gap:** P03 TEST migration, authenticated GET smoke checks and backend regression passed per prior evidence; 19 Dec local suite passed. Frontend on `origin/feature/frontend-authentication` (`29f8133`) has five static read-only section shells with no API calls; save/update/browser roundtrip unverified.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-03.F01 | Save single company identity and contact details | Backend built; frontend static read-only shells; integration pending |
| MVP-03.F02 | Capture GST status, GSTIN/PAN/CIN | Backend built; frontend static read-only shells; integration pending |
| MVP-03.F03 | Upload/manage logo and signature | Backend built; frontend static read-only shells; integration pending |

### MVP-04 — Invoice settings form | P03

- **Module:** Company settings  
- **Screen / submodule:** Invoice settings form  
- **Status:** BE built; FE static read-only shells; integration pending
- **Approved feature:** Set FY numbering, default terms, currency and invoice footer.  
- **Approved fields/actions:** Financial year, invoice prefix, starting number, padding, credit/debit note prefixes, due days, currency, terms, notes.  
- **Database target:** `billing_settings; document_sequences`  
- **Status basis / gap:** P03 backend implemented and TEST table created; local schema/hardening tests pass. Frontend static read-only shells only; numbering integrity end-to-end pending.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-04.F01 | Configure financial year and document prefixes | Backend built; frontend static read-only shells; integration pending |
| MVP-04.F02 | Set starting number and padding | Backend built; frontend static read-only shells; integration pending |
| MVP-04.F03 | Configure payment terms, due days, currency, footer | Backend built; frontend static read-only shells; integration pending |
| MVP-04.F04 | Protect document-series continuity | Backend built; frontend static read-only shells; integration pending |

### MVP-05 — Bank details form | P03

- **Module:** Company settings  
- **Screen / submodule:** Bank details form  
- **Status:** BE built; FE static read-only shells; integration pending
- **Approved feature:** Show payment instructions on invoices. One default bank.  
- **Approved fields/actions:** Bank name, account holder, account number, IFSC, SWIFT (if needed), branch, UPI ID (optional).  
- **Database target:** `bank_accounts`  
- **Status basis / gap:** P03 backend implemented; default-bank hardening test passes. Frontend static read-only shells only; live multi-bank single-default and frontend persistence acceptance pending. Historical-reference deletion guard remains unimplemented because invoices do not yet exist.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-05.F01 | Add and edit bank account | Backend built; frontend static read-only shells; integration pending |
| MVP-05.F02 | List payment accounts | Backend built; frontend static read-only shells; integration pending |
| MVP-05.F03 | Set exactly one default bank | Backend built; frontend static read-only shells; integration pending |
| MVP-05.F04 | Remove bank only when historically safe | Backend built; frontend static read-only shells; integration pending |

### MVP-06 — GST / export settings form | P03

- **Module:** Company settings  
- **Screen / submodule:** GST / export settings form  
- **Status:** BE built; FE static read-only shells; integration pending; statutory gate
- **Approved feature:** Set applicable tax treatments; confirm IRN requirement with CA.  
- **Approved fields/actions:** IRN applicability, LUT reference and validity (if used), export tax treatment.  
- **Database target:** `tax_settings`  
- **Status basis / gap:** P03 backend implemented; LUT conditional validation tested. Owner/CA treatment confirmation pending; frontend static read-only shells only.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-06.F01 | Configure IRN applicability | Backend built; frontend static read-only shells; integration pending |
| MVP-06.F02 | Capture LUT reference and validity | Backend built; frontend static read-only shells; integration pending |
| MVP-06.F03 | Configure export tax treatment | Backend built; frontend static read-only shells; integration pending |
| MVP-06.F04 | Hold statutory release until CA confirmation | Owner/CA decision pending |

### MVP-07 — Email settings form | P03

- **Module:** Company settings  
- **Screen / submodule:** Email settings form  
- **Status:** BE built; FE static read-only shells; integration pending
- **Approved feature:** Set SMTP and send a test email.  
- **Approved fields/actions:** Host, port, encryption, username, password, from name, from email, test recipient.  
- **Database target:** `email_settings`  
- **Status basis / gap:** P03 SMTP settings backend implemented with AES-256-GCM secret storage; local validation tests pass. Frontend static read-only shells only; real test-email integration and transport/TLS behavior not accepted.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-07.F01 | Configure SMTP connection and sender | Backend built; frontend static read-only shells; integration pending |
| MVP-07.F02 | Store SMTP secret securely | Backend built; frontend static read-only shells; integration pending |
| MVP-07.F03 | Send controlled test email | Backend built; frontend static read-only shells; integration pending |

### MVP-08 — Customer list / customer form | P04

- **Module:** Masters  
- **Screen / submodule:** Customer list / customer form  
- **Status:** BE built; live TEST passed per prior evidence; FE not implemented; integration pending
- **Approved feature:** Add, edit, search and deactivate customers.  
- **Approved fields/actions:** Customer name, contact person, email, phone, address, country, state, PIN, GSTIN, GST type, currency, due days.  
- **Database target:** `customers`  
- **Status basis / gap:** P04 create/read/update/list/duplicate/status TEST verification passed per prior handoff and 51 P04 automated tests pass locally. No customer frontend page, route, API module or test exists in the repository; navigation remains disabled.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-08.F01 | List and search customers | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-08.F02 | Add customer | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-08.F03 | Edit customer | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-08.F04 | Deactivate/reactivate customer | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-08.F05 | Validate GST and duplicate business identities | Backend TEST passed; frontend not implemented in repository; integration pending |

### MVP-09 — Service list / service form | P04

- **Module:** Masters  
- **Screen / submodule:** Service list / service form  
- **Status:** BE built; live TEST passed per prior evidence; FE not implemented; integration pending
- **Approved feature:** Maintain software, AMC, subscription and consulting services.  
- **Approved fields/actions:** Service code, name, invoice description, SAC, unit, default rate, currency, tax code, active.  
- **Database target:** `services`  
- **Status basis / gap:** P04 service persistence, decimal rate, tax reference and status TEST checks passed per prior handoff and locally. No service frontend page, route, API module or test exists in the repository.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-09.F01 | List/search service catalog | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-09.F02 | Add software/AMC/subscription/consulting service | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-09.F03 | Edit description/SAC/unit/rate/tax code | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-09.F04 | Deactivate/reactivate service | Backend TEST passed; frontend not implemented in repository; integration pending |

### MVP-10 — Tax rates list / form | P04

- **Module:** Masters  
- **Screen / submodule:** Tax rates list / form  
- **Status:** BE built; live TEST passed per prior evidence; FE not implemented; integration pending
- **Approved feature:** Maintain approved GST rates and non-taxable classifications.  
- **Approved fields/actions:** Tax name, treatment, GST %, effective from, effective to, active.  
- **Database target:** `tax_rates`  
- **Status basis / gap:** P04 tax-rate validation, decimal persistence and referenced-rate status protection TEST passed per prior handoff and locally. No tax-rate frontend page, route, API module or test exists in the repository.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-10.F01 | List/search tax rates | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-10.F02 | Create or edit classification and GST percentage | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-10.F03 | Maintain effective dates | Backend TEST passed; frontend not implemented in repository; integration pending |
| MVP-10.F04 | Activate/deactivate without breaking references | Backend TEST passed; frontend not implemented in repository; integration pending |

### MVP-11 — Invoice list | P05

- **Module:** Invoicing  
- **Screen / submodule:** Invoice list  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Search invoices by number, customer, date, FY and status.  
- **Approved fields/actions:** Search, customer, date range, FY, document status, payment status.  
- **Database target:** `invoices`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-11.F01 | List invoices | Not implemented / not verified |
| MVP-11.F02 | Filter by invoice number/customer/date/FY | Not implemented / not verified |
| MVP-11.F03 | Filter document and payment statuses | Not implemented / not verified |

### MVP-12 — New / edit invoice — header | P05

- **Module:** Invoicing  
- **Screen / submodule:** New / edit invoice — header  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Create one-time invoices or invoices for a billing period.  
- **Approved fields/actions:** Customer, invoice type/date, due date, PO/reference, service period, currency, exchange rate, place of supply, tax treatment, bank, notes.  
- **Database target:** `invoices`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-12.F01 | Create one-time or period invoice draft | Not implemented / not verified |
| MVP-12.F02 | Edit invoice header: customer, dates, reference, currency/FX | Not implemented / not verified |
| MVP-12.F03 | Set place of supply, tax treatment, bank, notes | Not implemented / not verified |

### MVP-13 — New / edit invoice — service lines | P05

- **Module:** Invoicing  
- **Screen / submodule:** New / edit invoice — service lines  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Add services, quantities, rates, discounts and tax.  
- **Approved fields/actions:** Service, description, SAC, unit, quantity, rate, discount amount, tax rate.  
- **Database target:** `invoice_lines`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-13.F01 | Add/remove service lines | Not implemented / not verified |
| MVP-13.F02 | Edit description/SAC/unit/quantity/rate | Not implemented / not verified |
| MVP-13.F03 | Apply per-line discounts and tax | Not implemented / not verified |

### MVP-14 — Invoice totals / preview | P05

- **Module:** Invoicing  
- **Screen / submodule:** Invoice totals / preview  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Calculate totals on server; support domestic, non-GST and approved export cases.  
- **Approved fields/actions:** Subtotal, discount, taxable amount, CGST, SGST/UTGST, IGST, round-off, total (calculated).  
- **Database target:** `invoices`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-14.F01 | Calculate subtotal, discounts and taxable value on server | Not implemented / not verified |
| MVP-14.F02 | Compute CGST+SGST/UTGST or IGST as applicable | Not implemented / not verified |
| MVP-14.F03 | Calculate round-off and invoice total | Not implemented / not verified |
| MVP-14.F04 | Preview domestic, non-GST and approved export scenarios | Not implemented / not verified |

### MVP-15 — Invoice detail / issue | P06

- **Module:** Invoicing  
- **Screen / submodule:** Invoice detail / issue  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Assign final FY number once; lock issued data; allow draft editing and permitted cancellation.  
- **Approved fields/actions:** Issue confirmation, cancellation reason (if permitted).  
- **Database target:** `invoices; document_sequences`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-15.F01 | Issue draft with final FY number once | Not implemented / not verified |
| MVP-15.F02 | Lock immutable issued snapshot | Not implemented / not verified |
| MVP-15.F03 | Allow edits while draft | Not implemented / not verified |
| MVP-15.F04 | Cancel issued invoice only when permitted and record reason | Not implemented / not verified |

### MVP-16 — GST e-invoice details (if applicable) | P06

- **Module:** Invoicing  
- **Screen / submodule:** GST e-invoice details (if applicable)  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Use approved IRP process; block final release until valid IRN / QR. No portal integration assumed.  
- **Approved fields/actions:** IRN, acknowledgment no./date, signed QR / response, status, cancellation reference.  
- **Database target:** `invoice_irn`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-16.F01 | Determine IRN requirement from approved rules | Statutory rule and implementation pending |
| MVP-16.F02 | Record approved IRP reference, acknowledgment and QR | Statutory rule and implementation pending |
| MVP-16.F03 | Block release until valid IRN/QR when mandated | Statutory rule and implementation pending |
| MVP-16.F04 | Record IRN cancellation reference | Statutory rule and implementation pending |

### MVP-17 — Invoice PDF / print preview | P07

- **Module:** PDF & email  
- **Screen / submodule:** Invoice PDF / print preview  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** One branded A4 template. Generate, store, print and download final PDF.  
- **Approved fields/actions:** No extra form; use issued invoice and saved branding.  
- **Database target:** `invoice_documents`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-17.F01 | Render single branded A4 invoice PDF | Not implemented / not verified |
| MVP-17.F02 | Store final document privately | Not implemented / not verified |
| MVP-17.F03 | Preview, print and download invoice PDF | Not implemented / not verified |

### MVP-18 — Send invoice / email history | P07

- **Module:** PDF & email  
- **Screen / submodule:** Send invoice / email history  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Send PDF to customer; resend and view success or failure.  
- **Approved fields/actions:** To, CC, subject, message, PDF attachment (auto).  
- **Database target:** `invoice_emails`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-18.F01 | Compose invoice email with PDF attachment | Not implemented / not verified |
| MVP-18.F02 | Send or resend using configured SMTP | Not implemented / not verified |
| MVP-18.F03 | Display delivery success/failure history | Not implemented / not verified |

### MVP-19 — Billing plan list / plan form | P08

- **Module:** Recurring billing  
- **Screen / submodule:** Billing plan list / plan form  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Set up AMC, subscription or retainer billing. Monthly, quarterly or yearly.  
- **Approved fields/actions:** Customer, plan name, contract/PO ref, start date, end date (optional), frequency, billing timing, first period, next billing date, currency, due days, tax treatment, place of supply, active.  
- **Database target:** `billing_plans`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-19.F01 | List and manage recurring billing plans | Not implemented / not verified |
| MVP-19.F02 | Create AMC/subscription/retainer plan | Not implemented / not verified |
| MVP-19.F03 | Configure dates, frequency and billing timing | Not implemented / not verified |
| MVP-19.F04 | Configure currency, due days, tax and location | Not implemented / not verified |
| MVP-19.F05 | Activate/deactivate plan | Not implemented / not verified |

### MVP-20 — Billing plan — service lines | P08

- **Module:** Recurring billing  
- **Screen / submodule:** Billing plan — service lines  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Save standard invoice lines for each billing cycle.  
- **Approved fields/actions:** Service, description, SAC, unit, quantity, rate, discount, GST code.  
- **Database target:** `billing_plan_lines`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-20.F01 | Attach service lines to recurring plan | Not implemented / not verified |
| MVP-20.F02 | Maintain quantity, rate, discount and GST per cycle | Not implemented / not verified |

### MVP-21 — Upcoming billing / generate next invoice | P09

- **Module:** Recurring billing  
- **Screen / submodule:** Upcoming billing / generate next invoice  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Auto-create one draft per due period; manual generate/retry. Never issue or email automatically.  
- **Approved fields/actions:** Due date filter, plan, generate / retry (actions).  
- **Database target:** `billing_cycles`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-21.F01 | Display due and upcoming billing periods | Not implemented / not verified |
| MVP-21.F02 | Generate one draft for each due period | Not implemented / not verified |
| MVP-21.F03 | Manual generate/retry while preventing duplicates | Not implemented / not verified |
| MVP-21.F04 | Never automatically issue/email | Not implemented / not verified |

### MVP-22 — Billing plan detail / invoice chain | P09

- **Module:** Recurring billing  
- **Screen / submodule:** Billing plan detail / invoice chain  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Show all periods and linked invoices; open draft, PDF or payment; duplicate prior one-time invoice as new draft.  
- **Approved fields/actions:** Period filter, invoice status, previous invoice reference (optional for a new plan).  
- **Database target:** `billing_cycles; invoices; billing_plans`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-22.F01 | View billing periods and invoice chain | Not implemented / not verified |
| MVP-22.F02 | Open linked draft/PDF/payment | Not implemented / not verified |
| MVP-22.F03 | Duplicate a prior one-time invoice into a new draft | Not implemented / not verified |

### MVP-23 — Pause / resume / renew plan | P09

- **Module:** Recurring billing  
- **Screen / submodule:** Pause / resume / renew plan  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Pause, resume or renew; create a linked new plan for changed rates. Keep older invoices unchanged.  
- **Approved fields/actions:** Action, effective date, new end date, next rate (if renewed), reason.  
- **Database target:** `billing_plans; billing_plan_events`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-23.F01 | Pause or resume plan | Not implemented / not verified |
| MVP-23.F02 | Renew into linked plan for changed rates | Not implemented / not verified |
| MVP-23.F03 | Maintain historical invoice and event integrity | Not implemented / not verified |

### MVP-24 — Invoice detail — record payment | P10

- **Module:** Payments  
- **Screen / submodule:** Invoice detail — record payment  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Record full or partial receipts; support invoice-level TDS if applicable.  
- **Approved fields/actions:** Receipt date, amount received (invoice currency), TDS amount, payment mode, reference, notes; actual INR received if foreign currency.  
- **Database target:** `invoice_payments`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-24.F01 | Record full or partial invoice receipts | Not implemented / not verified |
| MVP-24.F02 | Capture TDS when applicable | Not implemented / not verified |
| MVP-24.F03 | Record payment mode/reference and foreign-currency INR receipt | Not implemented / not verified |
| MVP-24.F04 | Reject excess settlement | Not implemented / not verified |

### MVP-25 — Payment history / reversal | P10

- **Module:** Payments  
- **Screen / submodule:** Payment history / reversal  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** View receipts and reverse incorrect entries; do not delete posted receipts.  
- **Approved fields/actions:** Payment, reversal date, reason.  
- **Database target:** `invoice_payments`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-25.F01 | Show receipt history | Not implemented / not verified |
| MVP-25.F02 | Reverse incorrect posted receipt with date/reason | Not implemented / not verified |
| MVP-25.F03 | Preserve audit history instead of deleting receipt | Not implemented / not verified |

### MVP-26 — Credit / debit note form & detail | P11

- **Module:** Invoice corrections  
- **Screen / submodule:** Credit / debit note form & detail  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Correct issued invoices with linked notes where required; no editing issued invoices.  
- **Approved fields/actions:** Invoice, note type, date, reason, affected line, quantity/value, tax adjustment.  
- **Database target:** `adjustment_notes; adjustment_note_lines`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-26.F01 | Create linked credit note or debit note | Not implemented / not verified |
| MVP-26.F02 | Select affected invoice/lines and tax adjustments | Not implemented / not verified |
| MVP-26.F03 | Prevent direct edits to issued invoices | Not implemented / not verified |

### MVP-27 — Note PDF / send | P11

- **Module:** Invoice corrections  
- **Screen / submodule:** Note PDF / send  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Generate and share linked correction note. Apply IRN if required.  
- **Approved fields/actions:** Recipient, subject, message.  
- **Database target:** `invoice_documents; invoice_emails; invoice_irn`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-27.F01 | Generate and send correction-note PDF | Not implemented / not verified |
| MVP-27.F02 | Apply IRN process when mandated | Not implemented / not verified |
| MVP-27.F03 | Track sending history | Not implemented / not verified |

### MVP-28 — Billing dashboard | P12

- **Module:** Billing overview  
- **Screen / submodule:** Billing dashboard  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** Show upcoming renewals, due drafts, issued, unpaid and overdue invoices.  
- **Approved fields/actions:** Date range, customer, currency.  
- **Database target:** `—`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-28.F01 | Show renewals, due drafts, issued invoices | Not implemented / not verified |
| MVP-28.F02 | Show unpaid and overdue summary | Not implemented / not verified |
| MVP-28.F03 | Filter by date/customer/currency | Not implemented / not verified |

### MVP-29 — Customer billing history | P12

- **Module:** Billing overview  
- **Screen / submodule:** Customer billing history  
- **Status:** Not implemented / not evidenced  
- **Approved feature:** View customer invoice chain, paid and outstanding totals; export invoice list.  
- **Approved fields/actions:** Customer, FY, service period, status, currency.  
- **Database target:** `—`  
- **Status basis / gap:** Approved MVP scope; no verified implementation or acceptance evidence in current baseline.

| Request feature ID | Submodule / feature requirement | Feature status |
|---|---|---|
| MVP-29.F01 | View customer invoice history and chain | Not implemented / not verified |
| MVP-29.F02 | Calculate paid/outstanding by currency | Not implemented / not verified |
| MVP-29.F03 | Filter FY/period/status | Not implemented / not verified |
| MVP-29.F04 | Export invoice list | Not implemented / not verified |

## 3.1 Verified P03/P04 audit and frontend integration coordination — 19 December 2026

This section is the independent verification checkpoint for NEXT-001 and NEXT-002. The latest remote frontend branch (`29f8133`) contains static read-only P03 shells and no P04 frontend; see section 3.2 for the field-level reconciliation.

### 3.1.1 Commands and verified results

| Check | Command (project root or noted directory) | Result |
|---|---|---|
| Server TypeScript | `server: npm run typecheck` | Passed |
| Server production build | `server: npm run build` | Passed |
| Server automated tests | `server: node --env-file=.env.test node_modules/vitest/vitest.mjs run` | **19/19 files, 188/188 tests passed** at initial audit; subsequent hardening suite **22/22 files, 232/232 tests passed** |
| Client TypeScript | `client: npm run typecheck` | Passed |
| Client production build | `client: npm run build` | Passed |
| Client automated tests | `client: npm test` | **10/10 files, 237/237 tests passed** |
| Client lint | `client: npm run lint` | Passed |
| Client formatting | `client: npm run format:check` | Passed |

The server test run requires `.env.test` because authentication/system suites read environment variables at import time. Without it, 3 suites fail on missing `DB_HOST`/`SESSION_SECRET` before tests execute; that is a test-runner configuration issue, not a product failure. The live TEST database checks (migration 0003/0004, grants, `scripts/p04/verify-test.ps1`) are **recorded prior evidence** from the handoff and were not re-executed in this audit because they require authorized credentials and must not be run casually.

### 3.1.2 P03 Settings backend review

Implemented: `server/src/modules/settings/*`, migration `0003_create_settings_tables.sql`, mounted at `/api/v1/settings` behind `authSessionMiddleware`.

| Area | Verified implementation | Gap / risk |
|---|---|---|
| Company profile | GET/PUT singleton, GSTIN/PAN/PIN validation, logo/signature upload and private asset retrieval | No route-level HTTP test; multipart parsing is custom and not covered by automated integration tests |
| Billing/invoice | GET/PUT singleton, FY/prefix/padding/16-char validation, `issuedSeriesConflicts` protection | `document_sequences` has no issuance code yet; continuity rule awaits P06 design/owner numbering decision |
| Banks | List/create/update/delete/set-default, transactional single-default, schema validation | Delete has **no historical-reference guard** (invoices do not exist yet); exactly-one-default after deleting the default bank is not enforced/documented |
| GST/export | GET/PUT singleton, LUT conditional validation, pending-CA enum states | Owner/CA confirmation still required before dependent issuance; no IRP integration in P03 |
| Email | GET/PUT singleton, AES-256-GCM secret at rest, secret omitted from GET/PUT responses, test-email endpoint | Contract v0.2.0 restricts encryption to `STARTTLS`/`TLS` (O-4); backend **rejects `NONE`**. Test-email throttle is an in-process global 15-second timer, accepted for MVP; real SMTP/TLS behavior unverified |
| Security consistency | Authenticated session and CSRF on all routes | P03 CSRF helper lacks the `Sec-Fetch-Site`/`Origin` checks implemented in P04 routes; same-origin enforcement is not equivalent across modules |
| Asset endpoint | `GET /assets/:id` exists and returns private/no-store image bytes | Endpoint is absent from `settings.md` inventory and must be documented for the frontend |

P03 automated coverage is limited to `settings.schemas.test.ts` (5 validation tests) and `settings.hardening.test.ts` (6 tests for bank default, asset kinds, series conflict and SMTP validation). There is **no P03 HTTP route test** comparable to `masters.http.test.ts`. P03 backend must not be marked accepted on the strength of the 188-test total alone.

### 3.1.3 P04 Masters backend review

Implemented: `server/src/modules/masters/*`, migration `0004_create_master_tables.sql`, mounted at `/api/v1/masters` behind `authSessionMiddleware`.

| Area | Verified implementation | Gap / risk |
|---|---|---|
| Endpoints | 15 routes: list/get/create/update/status for customers, services and tax rates; no DELETE | Approved contract v0.2.0 (section 3.2); backend matches |
| Customers | Paginated search/filter/sort, unique name, generated immutable `CUS-UUID` code, GST/PIN validation, active/inactive | Frontend must send uppercase enums, 2-letter country codes, integer `dueDays`, and omit response-only fields |
| Services | Exact decimal string rate (6 dp), tax FK validation, category enum, code normalization, status protection | `taxCode` free text in earlier UI must become `taxRateId` from tax-rates API; blank must be `null` |
| Tax rates | Decimal `gstPercent` (6 dp), treatment/zero-percent consistency, effective dates, referenced-rate deactivation block | No approved rate seed data; frontend must not invent statutory rates |
| Persistence/audit | Transactions, row locks, duplicate/deadlock mapping, redacted audit rows | `audit_logs` accepts these actions; no integration issue found locally |
| Tests | `masters.schemas.test.ts`, `masters.repository.test.ts`, `masters.http.test.ts` — 51 tests | Live TEST script passed previously; browser E2E still absent |

### 3.1.4 Frontend verified state

- `origin/feature/frontend-authentication` at `29f8133` (Shah Rizwan, 17 December 2026) is the latest available frontend branch. It contains `SettingsPage.tsx` plus five static section components: `CompanyProfileSection.tsx`, `InvoiceSettingsSection.tsx`, `BankDetailsSection.tsx`, `GSTExportSection.tsx` and `EmailSettingsSection.tsx`.
- Every field in every section is `readOnly`; there are no controlled inputs, form state, API modules, validation schemas, save buttons, upload controls or test-email actions. Examples: `CompanyProfileSection.tsx:22-79`, `InvoiceSettingsSection.tsx:27-75`, `BankDetailsSection.tsx:21-54`, `GSTExportSection.tsx:24-51`, `EmailSettingsSection.tsx:21-55`.
- Logo and signature render only the text “Logo upload will be available after integration.” / “Signature upload will be available after integration.” (`CompanyProfileSection.tsx:91,98`).
- `client/src/tests/settings.test.tsx` (449 lines) explicitly asserts that fields are `readonly` (lines 107, 110, 186, 261, 330, 411) and that no save/update/send/test-email button exists (lines 113, 190, 265, 334, 420). Those tests lock in the placeholder state and must be replaced during integration.
- No P04 customer, service or tax-rate page, route, API module, schema or test exists on any inspected local or remote branch. `client/src/app/navigation.ts` keeps `customers` and `masters` disabled; `client/src/app/routePaths.ts` has no masters routes.
- Therefore P03 frontend is a **static shell, not an integrated implementation**, and P04 frontend integration has **not started**. The client 237/237 test result was executed on the current backend branch and validates authentication/foundation plus the older placeholder; it does not cover the `29f8133` shells, whose tests were inspected only.
- Ownership label discrepancy: `DEVELOPMENT_PLAN.md` lists Rizwan as backend and Shahid as frontend, while Git author records show Shahid Shaikh on backend commits `37c6dc6`/`4d48499` and Shah Rizwan on the frontend commits `d41c078`…`29f8133`. Confirm the current frontend owner before assigning NEXT-003/NEXT-004.

### 3.1.5 P03/P04 contract coordination matrix (resolved 19 December 2026)

| ID | Contract item | Backend actual | Frontend action / decision |
|---|---|---|---|
| C-P03-01 | Company GET/PUT shape `data.company` | Returns `{company: null}` before first save; full object after PUT | Render an empty form for `null`; do not assume defaults are server-created |
| C-P03-02 | Logo/signature upload | `POST /company/logo` and `/signature` return `{asset:{id,url}}`; `GET /assets/:id` returns image bytes | Resolved in v0.2.0: asset retrieval documented; frontend adds upload/preview and asset IDs |
| C-P03-03 | Bank deletion | Deletes unconditionally when ID exists | Resolved in v0.2.0: retention rule fixed; guard required before P06 issuance |
| C-P03-04 | Default bank | Atomic single-default; deleting the default can leave zero defaults | Resolved in v0.2.0: exactly one default while banks exist; default deletion rejected unless promoted |
| C-P03-05 | Email encryption enum | Contract lists `NONE`; backend schema accepts only `STARTTLS`/`TLS` | **Resolved in v0.2.0 (O-4): `NONE` removed; UI offers only `STARTTLS`/`TLS`** |
| C-P03-06 | Email GET/PUT | Never returns password; `hasPassword` indicates stored secret; omitting password preserves it | UI must show a "leave blank to keep password" pattern and never display a masked stored value |
| C-P03-07 | Test email | `POST /email/test` returns `{sent:true}` only after SMTP acceptance; 503 on failure; 15s in-process throttle | Resolved in v0.2.0: current global 15s throttle accepted for MVP; UI surfaces 429/503 and does not auto-retry |
| C-P03-08 | Billing sequence | PUT does not consume numbers; rejects conflicting changes once a series is issued | UI should warn before changing FY/prefix/start/padding; no number preview that implies allocation |
| C-P03-09 | Tax/export | Pending-CA enums preserved; LUT fields conditionally required | UI must default to `PENDING_CONFIRMATION` and block release messaging until CA decision |
| C-P04-01 | List envelope | `{data:[],meta:{pagination}}`; status filter active/inactive/all; stable ID tie-break | Use `meta.pagination`; do not unwrap `data.customer` |
| C-P04-02 | Field mapping | Customer `contact`→DB contact_name, `address`→billing_address, `state`→state_code, `pin`→postal_code; service `taxRateId`; enums uppercase | Map labels to machine tokens; convert country names to 2-letter codes; strings for PIN/GSTIN/SAC/IDs/decimals |
| C-P04-03 | Create/update bodies | Strict objects; response-only `id`, `customerCode`, `active`, timestamps must be omitted | Strip metadata before POST/PUT; use returned record after save |
| C-P04-04 | Status | `PATCH /:id/status` with boolean; no DELETE | Use status toggle; never remove rows or simulate deletion in browser memory |
| C-P04-05 | Tax linkage | Service `taxRateId` must reference an active tax rate; referenced tax deactivation returns 409 | Replace free-text tax code with tax-rate dropdown; handle 409 by guiding reassignment |
| C-P04-06 | Duplicate/validation errors | 409 `DUPLICATE_RECORD`/`INVALID_STATUS`, 422 field details | Display field errors with safe fallbacks; refresh after ambiguous failures |
| C-P04-07 | Joint contract decisions | Name uniqueness (customers/tax rates), generated customer code, optional category, nullable tax selection, enum/date formats | Resolved in v0.2.0: unique names (O-3), generated code, optional category, nullable tax, enum/date formats accepted |

**Coordination outcome — approved 19 December 2026:** The endpoint, field, enum, error and pagination matrix is resolved in `settings.md` v0.2.0 and `masters.md` v0.2.0; both are approved baselines for NEXT-003/NEXT-004. Implementation handoff is in section 3.3.

## 3.2 NEXT-002 contract reconciliation result — 19 December 2026

### 3.2.1 Branch inspection

| Ref | Tip | Finding |
|---|---|---|
| `origin/feature/frontend-authentication` | `29f8133` (17 Dec 2026, Shah Rizwan) | Five P03 static settings sections plus `settings.test.tsx`; no P04 frontend |
| local `feature/frontend-authentication` | `0bfd17e` | Six commits behind the remote branch; do not use for audit |
| `feature/p03-frontend` | `6c5335d` | Integration merge containing Rizwan’s `d41c078` P03 shell and backend merge; no P04 UI |
| `origin/feature/p04-backend` | `4d48499` | Backend only; current worktree carries the older `d41c078` five-tab placeholder and 55-line test, not the `29f8133` shells |
| all other local/remote refs | — | `git grep` across every ref found only `client/src/app/navigation.ts` mentioning customers/masters; no P04 pages/routes/API modules |
| stashes | `stash@{0}`, `stash@{1}` | P02 authentication/e2e work only; no P03 forms or P04 masters |

The remote frontend branch was fetched read-only to inspect it. No branch was merged, checked out over the working tree, committed or pushed.

### 3.2.2 P03 field-level reconciliation

| Contract area | Rizwan branch evidence | Verified gap | Classification |
|---|---|---|---|
| Company identity/contact | `CompanyProfileSection.tsx:21-79` | All fields present but `readOnly`; no form state, defaults or API calls | Frontend |
| GST registration status | `CompanyProfileSection.tsx:26-29` | Free-text input, but backend requires enum `REGISTERED`/`UNREGISTERED` | Frontend |
| Logo/signature | `CompanyProfileSection.tsx:89-98` | Text placeholder only; no upload, preview or asset IDs | Frontend |
| Billing fields | `InvoiceSettingsSection.tsx:24-75` | Core fields present but `readOnly`; `invoiceFooter` from contract/backend is missing | Frontend |
| Bank fields | `BankDetailsSection.tsx:20-54` | Core fields present but `readOnly`; `isDefault` boolean required by backend is missing | Frontend |
| GST/export fields | `GSTExportSection.tsx:21-51` | Enum fields are free text; contract/backend has `lutValidFrom` and `lutValidTo`, UI has one “LUT Validity” | Frontend |
| Email fields | `EmailSettingsSection.tsx:20-55` | Core fields present but `readOnly`; no `hasPassword` handling; “Test Recipient” is shown as a settings field though it belongs to `POST /email/test`; no test action | Frontend |
| API modules | no `client/src/api/settings*` | No GET/PUT/upload/test-email calls | Frontend |
| Validation | no settings schema or form validation | No client-side field validation or server field-error mapping | Frontend |
| Response handling | none | No handling of `null` singletons, envelopes, 409/422/503 or CSRF refresh | Frontend |
| Tests | `settings.test.tsx:107,110,186,261,330,411,420` | Tests assert read-only fields and absence of save/send actions; they must be replaced, not extended | Frontend |

### 3.2.3 P04 frontend reconciliation

No P04 customer, service or tax-rate screen, route, API module, schema, test or navigation entry exists on any inspected ref. The contract’s “Frontend alignment for Rizwan” section (`masters.md:162-173`) is therefore an implementation specification, not evidence of completed work. The whole P04 frontend remains a frontend action.

### 3.2.4 Contract/backend mismatch register and classification

| ID | Verified finding | Evidence | Classification | Recommended resolution |
|---|---|---|---|---|
| C-P03-01 | Company/billing/tax/email GET return `{...:null}` before first save | `settings.routes.ts:25,30,44,49` | Contract + frontend | Contract states nullable singleton; frontend renders an empty form and sends a complete first PUT |
| C-P03-02 | `GET /assets/:id` implemented but absent from endpoint inventory; replacement semantics undocumented | `settings.routes.ts:73-74`; `settings.md:13-32` | Contract | Add asset retrieval, content type, private caching and replacement rules |
| C-P03-03 | Bank DELETE is unconditional | `settings.routes.ts:43`; `settings.repository.ts:36-40` | Backend | Add historical-reference guard when invoice references exist (P06); document current limitation |
| C-P03-04 | Deleting the default bank can leave zero defaults | `0003_create_settings_tables.sql:29-33`; `settings.repository.ts:36-40` | Backend (requirement MVP-05.F03 says exactly one default) | Block deletion of the default unless another is promoted, or atomically promote a survivor; UI must expose default selection |
| C-P03-05 | Contract lists encryption `NONE`; backend accepts only `STARTTLS`/`TLS` | `settings.md:125`; `settings.schemas.ts:37` | Contract + frontend | Remove `NONE`; render an enum select with only secure options |
| C-P03-06 | Email GET/PUT omit password and expose `hasPassword` | `settings.routes.ts:49-50` | Frontend | Use blank-to-keep semantics; never display a stored value |
| C-P03-07 | Test-email throttle is process-global 15 seconds | `settings.routes.ts:51-54` | Backend/technical | Decide per-user vs global; document 429 behavior; no frontend auto-retry |
| C-P03-08 | Billing PUT does not consume numbers but rejects issued-series changes | `settings.routes.ts:31-37`; `settings.billing.ts:6-22` | Frontend | Warn before FY/prefix/start/padding changes; no “next number” preview that implies allocation |
| C-P03-09 | Tax/export pending-CA enums and conditional LUT validation | `settings.schemas.ts:29-36` | Frontend + owner/CA | Default to `PENDING_CONFIRMATION`; block release messaging until CA decision |
| C-P03-10 | P03 CSRF lacks P04’s `Sec-Fetch-Site`, `Origin`/`Referer` and JSON media-type checks | `settings.routes.ts:21` vs `masters.routes.ts:19-45` | Backend | Align P03 with the P04 middleware before acceptance |
| C-P03-11 | P03 responses do not set `Cache-Control: private, no-store`; P04 does | `settings.routes.ts`; `masters.routes.ts:13` | Backend | Add the same private/no-store policy |
| C-P03-12 | No P03 HTTP route test | `server/tests/settings.schemas.test.ts`, `settings.hardening.test.ts` | Backend/test gap | Add authenticated/anonymous/CSRF/422/409/asset/test-email route tests |
| C-P03-13 | Readiness checks only migrations 0001/0002 | `server/src/database/readiness.ts:10` | Backend/deployment | Include 0003/0004 after those migrations are authorized and merged |
| C-P03-14 | `invoiceFooter` missing from Invoice Settings UI | `settings.md:60-73`; `InvoiceSettingsSection.tsx:24-75` | Frontend | Add the field to the form |
| C-P03-15 | One “LUT Validity” field instead of `lutValidFrom` + `lutValidTo` | `settings.md:96-108`; `GSTExportSection.tsx:41-44` | Frontend | Split into two ISO date fields, nullable outside LUT treatment |
| C-P03-16 | Bank `isDefault` control absent | `settings.md:78-94`; `BankDetailsSection.tsx:20-54` | Frontend | Add default selection/indicator and send the boolean |
| C-P03-17 | “Test Recipient” is rendered as a settings field but is not in `emailSchema` | `settings.schemas.ts:37`; `EmailSettingsSection.tsx:54-55` | Frontend | Keep it as the input to a separate test-email action; never send it in PUT `/email` |
| C-P04-01 | List envelope/pagination/filter contract | `masters.md:51-70` | Frontend | Use `data` array and `meta.pagination`; never unwrap nested keys |
| C-P04-02 | Field mapping and enum/name/code normalization | `masters.md:93-173` | Frontend | Map labels to machine tokens; uppercase enums; 2-letter country; integer `dueDays`; decimal strings |
| C-P04-03 | Response-only `id`, `customerCode`, `active`, timestamps | `masters.md:70` | Frontend | Omit on POST/PUT; use returned record after save |
| C-P04-04 | No DELETE; status via `PATCH /:id/status` | `masters.md:23-25`; `masters.routes.ts:76-80` | Frontend | Implement activate/deactivate toggle |
| C-P04-05 | Service `taxRateId` must reference an active tax rate; referenced tax deactivation returns 409 | `masters.md:136-138`; `masters.repository.ts:101-106,158-161` | Frontend | Use tax-rate dropdown; handle 409 by guiding reassignment |
| C-P04-06 | Error envelope and 409/415/422 behavior | `masters.md:31-49` | Frontend | Map field errors; refresh after ambiguous failures; no automatic mutation retry |
| C-P04-07 | Joint decisions: name uniqueness, generated customer code, optional category, nullable tax selection, enum/date formats | `masters.md:179` | Technical sign-off | Backend owner and frontend owner accept or amend these explicitly before integration sign-off |
| C-P04-08 | No P04 frontend on any ref | branch inspection above | Frontend | Build pages, routes, navigation, API modules, schemas and tests |
| C-P04-09 | Readiness checks omit 0004 | `readiness.ts:10` | Backend/deployment | Include 0004 with 0003 after authorized merge |

### 3.2.5 Owner decisions — approved 19 December 2026

| ID | Decision | Approved resolution |
|---|---|---|
| O-1 | GST/export/LUT/IRN applicability and release gate (MVP-06.F04) | Keep statutory GST/export/LUT/IRN decisions pending CA approval; preserve `PENDING_CONFIRMATION`; no dependent release before CA confirmation |
| O-2 | Document numbering continuity (MVP-04.F04, MVP-15) | Lock issued invoice numbering; reject conflicting FY/prefix/start/padding changes; never reuse numbers |
| O-3 | Customer and tax-rate name uniqueness (MVP-08, MVP-10) | Enforce unique Customer and Tax Rate names for the MVP |
| O-4 | SMTP encryption policy (MVP-07.F02) | Allow `STARTTLS`/`TLS` only; reject `NONE` with 422; UI must not offer `NONE` |
| O-5 | Contract baseline and ownership | P03/P04 contracts finalized as v0.2.0; frontend owner Rizwan; backend owner Shahid backend agent |

All five decisions are approved and recorded in `settings.md` and `masters.md` v0.2.0. No further owner decision is required for NEXT-003/NEXT-004 implementation; CA confirmation under O-1 remains a later P06 gate.

### 3.2.6 Reconciliation verdict

- Rizwan’s latest frontend branch `origin/feature/frontend-authentication` at `29f8133` exists and contains five P03 static read-only shells; they must be wired, not rebuilt.
- P04 frontend is absent from every inspected branch; NEXT-004 builds it from the approved contract.
- P03 and P04 contracts are now **approved v0.2.0 baselines**.
- NEXT-002 is complete. NEXT-003 (P03) and NEXT-004 (P04) are ready to execute under section 3.3.
- P03/P04 backend dependencies are implemented and regression-verified. P05 backend implementation remains gated by the approved P05 API contract and owner/CA calculation decisions (section 3.5), not by waiting for frontend acceptance; integrated phase acceptance is still pending.

## 3.3 NEXT-003 / NEXT-004 implementation handoff — 19 December 2026

**Ownership:** Rizwan — frontend; Shahid backend agent — backend. **Contracts:** `settings.md` v0.2.0 and `masters.md` v0.2.0 are frozen for implementation; contract changes require explicit agreement. **Constraints:** no migrations, credentials, merges, commits or pushes without authorization; no P05 work; keep P03 and P04 changes separate but coordinated.

### NEXT-003 — P03 Settings integration and backend hardening

Frontend (Rizwan), base `origin/feature/frontend-authentication` (`29f8133`):

1. Reuse `SettingsPage.tsx` and the five existing section components; replace `readOnly` placeholders with controlled forms. Do not rebuild the page structure.
2. Add settings API modules/schemas/hooks following existing `client/src/api/client.ts`, `csrf.ts`, `errors.ts` patterns.
3. Company: handle `null` with an empty form; send complete PUT; GST status select; logo/signature upload via `POST /company/logo|signature` and preview via `GET /assets/:id`; send `logoAssetId`/`signatureAssetId`.
4. Billing: add missing `invoiceFooter`; numeric integer fields; warning before changing issued FY/series; no number-allocation preview.
5. Banks: list/create/edit/delete/set-default; add `isDefault` control; handle 409 when deleting the default or referenced bank.
6. GST/export: enum selects; split “LUT Validity” into `lutValidFrom` and `lutValidTo`; default `PENDING_CONFIRMATION`; LUT fields required only for `LUT_WITHOUT_IGST`.
7. Email: encryption select with `STARTTLS`/`TLS` only; password write-only with `hasPassword` blank-to-keep pattern; move “Test Recipient” out of PUT `/email` into `POST /email/test`; handle 429/503 without auto-retry.
8. Replace the read-only `settings.test.tsx` assertions with integration tests; add browser E2E for save/reload persistence, upload/preview, bank default, negative validation and test-email error handling.

Backend (Shahid agent):

1. Add P03 HTTP route tests comparable to `masters.http.test.ts`: anonymous/401, CSRF/403, origin/JSON checks, 422 validation, 409 conflicts, assets, singleton `null`, email password non-disclosure and test-email responses.
2. Align P03 CSRF/origin/JSON media-type checks with P04 and add `Cache-Control: private, no-store`.
3. Enforce exactly one default bank while banks exist; reject deleting the default while other banks exist; document/implement the historical-reference guard obligation for P06.
4. Preserve O-1 pending states, O-2 issued-series lock and O-4 `NONE` rejection.
5. Extend readiness for migration 0003 only when authorized; do not execute migrations or grants.
6. Verify with full server regression, typecheck and build.

### NEXT-004 — P04 Masters frontend implementation

Frontend (Rizwan), after NEXT-003 or coordinated in a separate branch:

1. Build Customer, Service and Tax Rate list/form screens, routes, navigation entries and API modules/schemas/tests.
2. Follow `masters.md` exactly: `meta.pagination`; uppercase enums; two-letter country codes; integer `dueDays`; decimal-string `rate`/`gstPercent`; ISO date-only fields; omit response-only `id`/`customerCode`/`active`/timestamps on POST/PUT; use returned record after save.
3. Customers: enforce unique name (O-3); display server-generated `customerCode` read-only; activate/deactivate via `PATCH /:id/status`.
4. Services: replace free-text tax code with active tax-rate dropdown mapped to `taxRateId`; blank maps to `null`; handle 409 on referenced tax deactivation.
5. Tax rates: unique name (O-3); treatment/zero-percent validation; effective dates; no invented statutory rate seeds.
6. Add negative tests and browser E2E against isolated TEST DB; no production mock data or browser-memory persistence.

Backend (Shahid agent): backend is implemented and contract-aligned; add readiness coverage for migration 0004 when authorized and fix only defects proven by integration tests. No migration execution without authorization.

### Acceptance gate before NEXT-005

- NEXT-003 and NEXT-004 each have recorded unit/integration tests, typecheck/build, browser E2E, post-reload persistence and negative-path evidence.
- P03 backend security/test gaps closed; P04 backend contract unchanged or amendments agreed.
- Consolidated P01–P04 regression and security review recorded; merges only with authorization.
- P05 backend implementation remains blocked by the missing approved P05 contract and open owner/CA tax/rounding/numbering decisions; P03/P04 backend dependencies are complete (section 3.5).

## 4. Mandatory global controls (apply to every relevant feature)

- Single company, one initial admin; **no** configurable permissions/role master, inventory, purchasing, vendor, payroll, expenses or general ledger.
- Use source-of-truth approved scope and horizontal desktop navigation; no permanent sidebar.
- Never allocate invoice/credit/debit final numbers while saving drafts or settings; assign upon issue; unique per FY and series; preserve gaps/cancelled numbers, immutable issued snapshots; GST document number max 16 characters.
- Recurring: unique cycle `(plan_id, period_start)`; generate **drafts only**; advance schedule after successful draft creation; retain/recover missed cycles; review tax/rates/FX before issue.
- Payments: use decimal arithmetic; prevent overpayment; no customer advances or allocation across invoices in MVP; preserve posted receipt reversal history; keep currencies separate.
- Secrets encrypted; secure password hashing/session/CSRF; least-privilege DB access, audit-safe errors, private PDF document storage and tested backup/restore.
- Confirm GST registration, applicable export/LUT and IRN rules with owner/CA before dependent release; no unapproved IRP automation; do not assume zero-rating.
- No changes to TEST/DEV/PROD migrations, secrets, GRANTs, Git push/merge or destructive changes without explicit authorization appropriate to the environment.

## 5. Next agent execution sequence (dependency-safe, no rework)

| Task ID | Workstream | Status (19 Dec) | Agent instructions | Required output / gate |
|---|---|---|---|---|
| NEXT-001 | Baseline and ownership review | **Complete** | Read root `DEVELOPMENT_PLAN.md`, any `AGENTS.md`/`agent.md`, approved requirements, phase roadmap, decisions, current Git branches/PRs and both sides of P03/P04. Preserve unrelated untracked `P03-PATCH-README.txt`, `P03-README.txt`, `README.txt`. | Read-only audit; discrepancy log produced in section 3.1; historical statuses preserved. |
| NEXT-002 | Contract reconciliation with frontend owner | **Complete 19 Dec 2026** | Branch inspection and reconciliation completed (section 3.2); owner decisions O-1…O-5 approved and contracts finalized as v0.2.0 (section 3.3). | Signed-off P03/P04 contracts v0.2.0; implementation handoff issued. |
| NEXT-003 | P03 Settings integration and backend hardening | **Backend hardening complete 19 Dec 2026; frontend pending** | Rizwan (frontend): wire the five existing static shells at `29f8133` to APIs; add missing fields/actions and replace read-only tests. Shahid agent (backend): **done** — added P03 HTTP/bank tests (22/22 files, 232/232 tests), shared CSRF/origin/JSON parity with P04, private/no-store headers, single-default/historical-reference bank rules, asset validation, readiness 0001-0004 and TEST grant script (section 3.4). | Backend evidence recorded in section 3.4; remaining: frontend forms, browser E2E save/reload, asset upload, bank default, negative validation and test-email behavior. |
| NEXT-004 | P04 Masters frontend implementation | Ready after/parallel to NEXT-003 on a separate branch | Rizwan: build Customer, Service and Tax Rate pages/routes/navigation/API modules/schemas/tests per approved `masters.md` v0.2.0; no existing P04 frontend to reuse. Keep separate but coordinated with P03. | Recorded browser E2E, negative tests, tax-linkage and post-reload persistence against isolated TEST DB; no unintended regression. |
| NEXT-005 | Consolidated P01–P04 acceptance | Pending after NEXT-003/004 | Run targeted + full FE/BE regressions, typechecks/builds, migration checks and regression/security review. Confirm formal phase review, PR and merges only with approval. | Acceptance notes split by verified, conditionally accepted and deferred with evidence. |
| NEXT-006 | P05 invoice drafts/calculations | **Backend dependencies implemented; NOT READY: P05 draft contract and owner/CA decisions pending** | Approve tax/decimal rules and `docs/api-contracts/modules/invoices.md` v0.1.0-draft (section 3.7), apply authorized readiness grant, implement invoice list/drafts/lines/totals/preview on a branch from pushed P03/P04 readiness. | MVP-11-14 checked individually via TEST and FE E2E. |
| NEXT-007 | P06 issuance/IRN | Blocked by P05 and CA decisions | Implement issuance, monotonic FY sequence and immutable snapshots; conditional IRN/QR workflow only after approved legal rules. | MVP-15–16 plus concurrency/cancel tests. |
| NEXT-008 | P07 PDF and email | Blocked by P06 | Build branded PDF and private storage, send/resend and delivery log. | MVP-17–18 plus access/security checks. |
| NEXT-009 | P08 recurring plans | Blocked by P07 | Create plans and line templates with schedule validation. | MVP-19–20 tests. |
| NEXT-010 | P09 generation/continuity | Blocked by P08 | Generate idempotent drafts per period; missed-cycle recovery, chain, renewal, pause/resume. | MVP-21–23 tests. |
| NEXT-011 | P10 payments | Blocked by P06/P09 | Receipts, TDS, reversals, outstanding reconciliation; currency separation. | MVP-24–25 tests. |
| NEXT-012 | P11 corrections | Blocked by P06/P07/P10 | Credit/debit notes, linked adjustment PDFs/emails and IRN conditions. | MVP-26–27 tests. |
| NEXT-013 | P12 dashboards | Blocked by P09–P11 | Reconciled due/unpaid/history/customer export. | MVP-28–29 tests. |
| NEXT-014 | P13 release | Blocked by all phases | Full security/regression, backups & restore, production configuration, UAT, signed approvals and deployment. | Production acceptance evidence. |

## 6. Rules for updating this file and the project plan

1. Preserve `MVP-01`…`MVP-29` IDs, approved labels, business fields, and P00–P13 sequence; add only subordinate feature/task IDs. Never imply the tracking breakdown creates new business scope.
2. Record date, branch, commit, migration, test command/result, API/UI evidence, reviewer and decision for each status change. **Code exists** ≠ **TEST verified** ≠ **integrated** ≠ **accepted**.
3. Update the roadmap, progress tracker and `DEVELOPMENT_PLAN.md` only after reading their current on-disk versions and reconciling historical information; do not invent phase percentages.
4. Do not overwrite `AGENTS.md` or `agent.md` without reading existing agent instructions and preserving stricter safety/review constraints. This register can be linked as the agent requirements baseline.
5. Keep backend TEST fixtures inactive as the existing P04 verifier does. Do not re-run migration 0004 just to satisfy a status box; check applied migrations first.
6. Do not mark P03/P04 complete overall until frontend integrations, authenticated API flow, negative/error handling, persistence, regression and explicit owner approval are evidenced.
7. Optimize for 31 December deadline by completing dependency-safe tasks in batches, while maintaining tests and formal approvals. No placeholder code, mock success states, unsafe shortcuts or missing approved features.

## 7. Agent kickoff prompt

> Read this register and the original approved `docs/requirements/mvp-scope.md` in full, then inspect current `DEVELOPMENT_PLAN.md`, any `AGENTS.md`/`agent.md`, roadmap, decisions and current source. Verify the most recent branches/commits rather than accepting an old status. NEXT-001 and NEXT-002 are complete; P03/P04 contracts are approved v0.2.0 and ownership is Rizwan (frontend) / Shahid backend agent. Start at NEXT-003 (wire existing P03 shells and close P03 backend gaps) and NEXT-004 (build P04 frontend separately but coordinated) per section 3.3, then complete integration with end-to-end TEST evidence. Preserve approved scope (MVP-01–29), phase ordering (P00–P13), existing working code and unrelated files. Update status only from demonstrable evidence. Before touching DB migrations/grants, Git push/merge, secrets, or production, obtain the proper authorization. Do not start P05 implementation before the approved P05 contract and owner/CA decisions in section 3.5. Give concise batch results, exact remaining blockers and next executable task; do not stop after a planning report.

## 8. Provenance / uncertainty

- **Approved requirements and phase mapping:** provided `olive-p04-source.zip` → `docs/requirements/mvp-scope.md` and `docs/development-workflow/module-roadmap.md`.
- **Historical phase tracker:** provided archive → `docs/development-workflow/progress-tracker.md` (7 Dec snapshot; not the current project state).
- **Recent execution evidence:** user-shared P03 TEST migration/smoke checks and P04 `npm run db:migrate:test`, local grants, `verify-test.ps1` successful output, commit `4d48499` and remote push of `feature/p04-backend`.
- **Frontend position (verified 19 December 2026):** P03 on `origin/feature/frontend-authentication` (`29f8133`) is five static read-only section shells; P04 frontend is absent on all refs. Earlier "reported built/tested" statements are not evidence of integration and are corrected in sections 3.1–3.2.
- **Unavailable in reviewed ZIP:** root `AGENTS.md`/`agent.md` (none present at repository root), current remote merge/PR statuses beyond local refs, latest external frontend branch source not committed to this repository, and formal CA sign-offs. These must be verified before making acceptance claims.
- **Local re-verification (19 December 2026):** initial audit server 188/188 tests; subsequent hardening suite **22/22 files, 232/232 tests**; client 237/237 tests; server/client typecheck and builds passed. Live read-only TEST checks re-verified `/health`, anonymous 401/cache headers and migrations 0001-0004; authenticated P03 live run and readiness grant remain pending.

## 3.4 NEXT-003 backend hardening result — 19 December 2026

**Scope executed:** Shahid backend agent P03 backend workstream only (NEXT-003 backend tasks 1–6). Rizwan's P03/P04 frontend files were not touched; no migrations, grants, credential changes, commits, pushes or merges were performed.

### 3.4.1 Implemented backend corrections

| Gap | Correction | File |
|---|---|---|
| C-P03-10 CSRF/origin/JSON parity | Extracted shared `csrfProtection` middleware and applied it to both P03 and P04: timing-safe `X-CSRF-Token`, `Sec-Fetch-Site: cross-site` rejection, `Origin`/`Referer` allow-list (dev localhost:5173 plus `APP_ORIGIN`), `application/json` requirement for JSON mutations; asset uploads use the same checks with `multipart/form-data` requirement | `server/src/middleware/csrf.ts`, `settings.routes.ts`, `masters.routes.ts` |
| C-P03-11 private cache | All authenticated settings responses (including errors) set `Cache-Control: private, no-store`; asset retrieval additionally sets `X-Content-Type-Options: nosniff` and `Content-Length` | `settings.routes.ts` |
| C-P03-04 default bank | Exactly one default enforced in `bankWrite`: first/legacy zero-default bank is auto-promoted; promoting clears the previous default atomically; demoting the current default is rejected 409; duplicate account number + IFSC return 409; `ER_DUP_ENTRY`/lock failures map to safe 409 conflicts | `settings.repository.ts` |
| C-P03-03 historical reference | `deleteBank` rejects deleting the current default while other banks exist (409) and blocks deletion of banks referenced by any `bank_account_id` column discovered from `information_schema` (blocks future `invoices`/payment references); last bank deletion remains allowed | `settings.repository.ts` |
| Asset handling | Upload requires `multipart/form-data` with a valid boundary, strict single `file` part, 2 MiB cap, validated PNG (signature + non-zero dimensions) or JPEG (SOI/EOI); retrieval rejects non-image stored MIME types with 404 | `settings.routes.ts` |
| Test-email secrets | Encryption/decryption extracted to `settings.crypto.ts` (AES-256-GCM unchanged, HKDF-derived key); responses never expose password; omitted password preserves stored secret | `settings.crypto.ts`, `settings.routes.ts` |
| C-P03-13 / C-P04-09 readiness | Readiness now requires migrations `0001`, `0002`, `0003`, `0004` with checksums (covers P02-P04) | `readiness.ts`, `tests/system.test.ts` |
| TEST runtime grants | Added `scripts/p03/grants-test.sql` for P03 settings tables plus `schema_migrations` SELECT; P04 grants script also records readiness SELECT. No grants were executed | `scripts/p03/grants-test.sql`, `scripts/p04/grants-test.sql` |
| TEST LAN bind | Optional `TEST_BIND_HOST` accepts loopback or RFC1918 IPv4 only in `NODE_ENV=test`; other environments always bind `127.0.0.1`; tested | `src/config/env.ts`, `src/server.ts`, `.env.example`, `tests/server-config.test.ts` |
| C-P03-12 HTTP tests | Added P03 HTTP route suite (19 tests) and bank repository suite (10 tests), including anonymous/inactive 401, CSRF/origin/JSON 403/415, cache headers, singleton null, validation 422, banking 409/404, issued-series 409, LUT rules, email non-disclosure, test-email 429/503, asset upload/retrieval negative paths | `tests/settings.http.test.ts`, `tests/settings.banks.test.ts` |

Preserved rules: O-1 pending-CA enums/LUT validation unchanged; O-2 issued-series conflict logic unchanged; O-4 rejects SMTP `NONE`; numbering allocation unchanged.

### 3.4.2 Re-verification evidence

| Check | Command | Verified result |
|---|---|---|
| Server typecheck | `server: npm run typecheck` | Passed |
| Server build | `server: npm run build` | Passed |
| Server tests | `server: node --env-file=.env.test node_modules/vitest/vitest.mjs run` | **22/22 files, 232/232 tests passed** (adds `server-config.test.ts`, readiness 0004 test and renamed crypto module; was 19 files/188 tests) |
| Live TEST read-only checks | `curl.exe` against running `127.0.0.1:5001`; migration checksum query via local migration account | `/health` 200 `no-store`; `/settings/*`, `/masters/customers`, `/settings/assets/1` all 401 with `private, no-store`; TEST migrations 0001-0004 applied and checksums match. `/ready` returns 503 because `olive_billing_test_app` lacks `SELECT` on `schema_migrations`; grant not executed. |
| Source packaging | `git check-ignore` / `git status` | A required module was ignored by `*.secrets.*`; renamed to `settings.crypto.ts` (import updated) so normal Git tracking works. |
| Client typecheck/build | `client: npm run typecheck`, `npm run build` | Passed |
| Client tests | `client: node node_modules/vitest/vitest.mjs run --maxWorkers=2` | **10/10 files, 237/237 tests passed** (initial default-worker run hit 3 jsdom worker startup timeouts; rerun with reduced concurrency passed) |

Frontend P03/P04 integration and browser E2E remain **not done**. Read-only live TEST checks and migration 0001-0004 checksums were re-verified; authenticated live P03 verification and the `schema_migrations` SELECT grant remain pending. No migration, grant or credential change was executed.

### 3.4.3 Remaining NEXT-003 items

- **Frontend (Rizwan):** wire five read-only section shells to v0.2.0 APIs; add controlled forms, `invoiceFooter`, `isDefault`, split LUT dates, `hasPassword`, asset upload/preview, error handling and replace read-only tests; browser E2E save/reload/negative paths.
- **Owner / DBA authorization:** run the pending `GRANT SELECT ON olive_billing_test.schema_migrations TO 'olive_billing_test_app'@'127.0.0.1';` from `server/scripts/p03/grants-test.sql` or `server/scripts/p04/grants-test.sql`; then `/ready` can return 200. No grant was executed. Verify the runtime account host before applying (runtime connection reports `olive_billing_test_app@127.0.0.1`).
- **Live authenticated P03 verification:** unauthenticated live checks and DB migration/checksum checks passed; a live authenticated P03 run still requires the TEST login password/authorization (not re-run; P04 live verifier was only prior evidence).
- **NEXT-005 / deployment:** readiness now includes migration `0004`; apply `0004` and the grants script in the target environment before release readiness. Final P03/P04 acceptance still requires frontend forms, browser E2E, consolidated regression and explicit merge approval.
- NEXT-003 overall remains **in progress** for frontend integration/acceptance; backend hardening is complete apart from the pending TEST grant and authenticated live run.

### 3.5 P05 backend readiness and parallel development strategy - 19 December 2026

**Backend dependency position (verified):** P02 auth, P03 settings and P04 masters backend code are present on `feature/p04-backend` / pending work; migrations `0001`-`0004` are applied in TEST with matching checksums; server and client regression tests passed. P03/P04 contracts are approved v0.2.0. This establishes backend implementation readiness without waiting for Rizwan's frontend integration, but it is not phase acceptance.

**P05 backend prerequisites not yet satisfied:**

1. No approved P05 API contract exists; `docs/api-contracts/modules/invoices.md` v0.1.0-draft is provided for owner review (section 3.7) and must be approved before coding.
2. Owner/CA decisions remain open for GST registration, export/LUT treatment, FX handling, rounding/round-off and invoice starting numbering/FY continuity (decision register). These affect P05 calculations and P06 issuance.
3. The pending `schema_migrations` SELECT grant must be applied to make `/ready` pass in TEST; no migrations/grants were executed in this batch.
4. P03/P04 backend changes are uncommitted on `feature/p04-backend`; merge/push requires owner approval. Frontend P03/P04 integration remains pending and is tracked separately.

**P05 scope (approved MVP-11-14 only):** invoice list/search; draft header create/edit (customer, type/date, due date, reference, service period, currency, FX, place of supply, tax treatment, bank, notes); service lines (description, SAC, unit, quantity, rate, discount, tax rate); server-authoritative decimal totals/preview (subtotal, discount, taxable, CGST, SGST/UTGST, IGST, round-off, total) with domestic/non-GST/approved export cases. No issuance/final numbering (P06), PDF/email (P07), or unapproved tax rules.

**Parallel development strategy:** Rizwan continues NEXT-003/NEXT-004 frontend on separate coordinated branches against frozen v0.2.0 contracts while backend closes the TEST grant and prepares P05. Backend P05 implementation starts only after the P05 contract and owner/CA calculation decisions are approved; branch from the pushed P03/P04 readiness branch (or `develop` after approved merge), never from uncommitted files. Do not block P05 backend preparation on frontend E2E beyond the dependency gates above.

**P05 implementation sequence (after approval):** (1) approve the draft contract and business decisions; (2) add migration `0005` for `invoices`/`invoice_lines` with decimal types, constraints and FK indexes plus grants; (3) add P05 schemas and server decimal calculation module with exact per-line tax/discount/rounding tests; (4) transactional draft CRUD, status/list filters and sequence-safe non-allocation; (5) live TEST verifier with synthetic inactive fixtures; (6) frontend editor/list per approved contract; (7) consolidated regression and review. P05 remains **not READY FOR IMPLEMENTATION** until the contract and owner/CA decisions are approved; backend dependency verification is complete.

### 3.6 P02 TEST read-only verification - 19 December 2026

- **Migration 0002:** `schema_migrations` (official tracking table, same filename/normalized SHA-256 checksum validation as the migration runner) records `0002_create_authentication_tables.sql` as `APPLIED` with a matching checksum; `0001`, `0003` and `0004` also match. The migration runner was not executed because it is not status-only and could apply missing migrations; no migration was run.
- **Authentication tables:** `users`, `sessions` and `audit_logs` exist with the expected columns and foreign-key/check schema; `schema_migrations` is present.
- **Dedicated TEST account:** id `1`, non-sensitive identifier `integration.test@olive-billing.invalid`, status **active**, password credential present (hash never selected/output). **Roles:** none; the schema has no role/permission tables and the approved MVP is single-administrator. Account is suitable for P02 acceptance once the owner supplies/authorizes the TEST password for a live login run. Approved seed/setup process: `server/scripts/be0202/create-test-user.mts`; it was not run because the account already exists.
- **Backend TEST environment:** `NODE_ENV=test`; database `olive_billing_test` at `127.0.0.1:3307`; runtime account `olive_billing_test_app` (non-root, distinct from migration account); API bound via `TEST_BIND_HOST` to a private TEST IPv4 address; `APP_ORIGIN` configured. Live read-only checks: `/api/v1/health` 200 `no-store`; anonymous `/api/v1/auth/me` 401; login route mounted. `/api/v1/ready` remains 503 pending the `schema_migrations` SELECT grant. Login POST was not executed because it writes session/audit rows and requires authorized credentials. No database writes, credential changes, migrations or grants were performed.

### 3.7 P05 backend readiness review - 19 December 2026

**Verdict: P05 remains NOT READY FOR IMPLEMENTATION.** P02-P04 backend dependencies are verified; blockers are the missing approved P05 contract and open owner/CA business rules, plus the pending TEST readiness grant. Frontend acceptance is not a P05 backend prerequisite.

- **Approved P05 scope (MVP-11-14):** invoice list/search (number, customer, date range, FY, document/payment status); draft header create/edit (one-time or period, customer, dates, references, service period, currency/FX, place of supply, tax treatment, bank, notes); draft service lines (service, description, SAC, unit, quantity, rate, discount, tax rate); server-authoritative totals/preview for domestic, non-GST and approved export cases. Out of scope: issuance/numbering/immutability/cancellation (P06), IRN, PDF/email, recurring plans, payments, notes and dashboards. Drafts never allocate invoice numbers.
- **Draft contract:** `docs/api-contracts/modules/invoices.md` v0.1.0-draft proposes `/api/v1/invoices` list, detail, draft create and full draft replace plus stateless preview. It is **not approved**, invents no business rule, and marks unresolved decisions P05-U01-U10: GST/export/LUT/place-of-supply, FX/totalInr, rounding and split rounding, tax-rate mapping/effective dates, document type/period and plan/source links, financialYear/draft numbering, document/payment status filters, draft edit/discard and inactive-master behavior, ETag/If-Match/idempotency, and proposed path/enums/nullability.
- **`/api/v1/ready` 503 cause:** `server/src/database/readiness.ts` queries `schema_migrations` as runtime account `olive_billing_test_app@127.0.0.1`, which lacks SELECT on `olive_billing_test.schema_migrations`. Minimum restricted correction (not executed): `GRANT SELECT ON olive_billing_test.schema_migrations TO 'olive_billing_test_app'@'127.0.0.1';` by an authorized DBA/migrator, then confirm `/ready`; no write/DDL privilege needed. The grant is recorded in `server/scripts/p03/grants-test.sql` and `server/scripts/p04/grants-test.sql`.
- **Pending Git review:** current `feature/p04-backend` at `4d48499` contains uncommitted NEXT-002/003 P03/P04 readiness changes (shared CSRF, private/no-store cache, bank/asset safeguards, routing/readiness/config, tests, P03/P04 grant scripts, contract/system docs, handoff, P05 draft contract). Exclude unrelated untracked root files `P03-PATCH-README.txt`, `P03-README.txt`, `README.txt`. `settings.crypto.ts` is trackable normally after rename.
- **Safe publication strategy (commands only, with authorization):** create `feature/p03-p04-backend-readiness` from `4d48499`; commit backend hardening/tests/scripts separately from documentation (including P05 draft and handoff) excluding root text files; run publication-security review and push only with owner approval; no merge without review. Create `feature/p05-invoices` after P05 approvals from the pushed readiness branch (or merged `develop`), never from uncommitted files. No commits, pushes, merges, migrations, grants, DB writes or credential changes were performed.

## 4. Mandatory global controls (apply to every relevant feature)
