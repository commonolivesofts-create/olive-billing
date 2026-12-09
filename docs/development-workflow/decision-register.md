# Decision register and open gates

Status snapshot: 7 December 2026.

This register preserves approved project decisions and outstanding gates. It records the status of the P01 implementation baseline without granting formal P01 closure or P02 implementation authorization.

## 1. Historical planning approvals

The following planning decisions were approved on 28 November 2026:

| Step | Approved decision |
|---|---|
| 3.1 | MVP scope and requirement mapping |
| 3.2 | Technology stack |
| 3.3 | Application architecture |
| 3.4 | Database standards |
| 3.5 | API standards |
| 3.6 | UI standards |
| 3.7 | Security architecture |
| 3.8 | Implementation roadmap |

The shared planning documentation was subsequently reviewed and merged through PR #1. The development workflow was established before P01 implementation. The approved 29-entry MVP scope and roadmap remain unchanged.

Inventory, product, supplier and purchase management are outside the approved MVP scope. Scope changes require explicit approval.

## 2. Resolved P01 decisions

| ID | Decision | Status and evidence |
|---|---|---|
| P01-D01 | Use a single shared repository with separate client and server ownership, develop-based feature branches and reviewed pull requests. | Applied during P01; PR #2 and PR #3 merged into develop. |
| P01-D02 | Use Node.js 24 as the common runtime major version, separate client/server npm manifests and lockfiles, and approved dependencies installed incrementally. | Applied; dependency verification and builds passed. Exact machine patch versions may differ within the approved runtime constraints. |
| P01-D03 | Use the existing local XAMPP MariaDB installation for development, with application-specific databases and local configuration. | Connectivity and migration validation passed. Production database selection and restricted runtime accounts remain open. |
| P01-D04 | Use versioned SQL migrations, normalized SHA-256 checksums, execution locking and recorded migration status. Never edit an applied shared migration; use reviewed forward migrations. | Foundation migration 0001 and migration runner implemented. Further migration and recovery requirements remain gated. |
| P01-D05 | Use the relative /api/v1 API prefix, development proxy and planned same-origin production reverse proxy. | Development integration verified. Production proxy configuration remains pending. |
| P01-D06 | Use standard JSON success/error envelopes, stable error codes, server-generated UUID request IDs, string identifiers and decimal strings for financial values. | Shared standards approved; applicable foundation response behavior verified. Financial module behavior remains pending. |
| P01-D07 | Default JSON request limit of 100 KB (102400 bytes); malformed JSON returns 400 BAD_REQUEST, oversized JSON returns 413 BAD_REQUEST, unsupported encoding or charset returns 415 BAD_REQUEST, and schema validation failures return 422 VALIDATION_ERROR. | Approved during BE-01.05 on 30 November 2026; applicable regression tests passed. File-transfer limits remain module-specific. |
| P01-D08 | Use sanitized structured logs, request correlation, Helmet security headers and general API rate limiting. | Foundation controls implemented. General limit is 300 requests per minute per IP using an in-memory store; production trust and storage configuration remain pending. |
| P01-D09 | Use a shared transaction utility with explicit connection ownership, commit/rollback handling and cleanup. No automatic transaction retry. | Implemented in BE-01.08; transaction regression tests passed. Business-specific transaction rules remain pending. |
| P01-D10 | Use GET /api/v1/health for liveness and GET /api/v1/ready for database and required migration readiness. No authentication or CSRF requirement for foundation probes. | Implemented and tested; joint system contract review and OpenAPI specification validation completed during FC-02. |
| P01-D11 | Establish reusable frontend design tokens, horizontal navigation, forms, tables, dialogs and asynchronous states. | Foundation implementation complete. Original ITSAZZ reference, branding assets and final visual approval remain open. |
| P01-D12 | Centralize frontend API access, runtime response validation and server-state management. Allow at most one automatic retry for eligible transient GET failures; do not automatically retry HTTP 500 or mutation requests. | Retry discrepancy corrected in b31c9d8 before PR #3 merge; targeted and combined regression passed. See API standards for detailed eligibility. |
| P01-D13 | Complete independent cross-review, contract verification, reviewed merges and combined regression before phase closure. | FC-01 through FC-04 completed. Combined automated regression: 185/185 passed. FC-05 remains pending. |
| P01-D14 | Consolidate P01 evidence in one documentation-only pull request, preserving the accepted implementation baseline and existing feature branches. | Approved 7 December 2026; branch docs/p01-foundation-closure created. Documentation review, publication checks and merge remain pending. |

Accepted application implementation baseline:

`8b64fc3f8a749c51992fe48e0ffe48ee72e836c2`

Implementation evidence and limitations are maintained in [P01 closure report](p01-closure-report.md). Deferred findings are maintained in [Technical observations](technical-observations.md).

## 3. Outstanding decisions and mandatory gates

| Open item | Required before | Owner |
|---|---|---|
| Public repository authorization confirmed; security verification and owner approval of sanitized changes | Every commit and push | Both / owner |
| Branch protection and reviewer rules; CI configuration and enforcement status | Enforced shared workflow; manual review meanwhile | Company administrator |
| Exact dependency versions and compatibility for new modules; maintain approved runtime and lockfile constraints | Each new dependency installation or upgrade | Both |
| ITSAZZ reference, logo, palette and design verification | Final frontend visual approval | Frontend developer / owner |
| Column-level types, nullability, constraints and indexes | Each migration | Backend developer |
| Restricted database runtime accounts, migration privileges and runtime session settings | Review before dependent protected or date-sensitive functionality; mandatory production verification | Backend developer / administrator |
| Extend required migration validation as new migrations are introduced | Each dependent migration and readiness contract update | Backend developer |
| P02 authentication requirements, database design, API contracts, dependencies, security controls and task allocation | P02 implementation | Both / owner |
| Invoice starting number, FY/series, historical continuity/migration decision | Numbering and issuance | Owner / Backend developer |
| Company tax registration, GST/export/LUT, IRN/IRP, FX and rounding | Applicable tax/issuance implementation and go-live | Owner / CA |
| PDF renderer, branded A4 layout and SMTP provider | P07 | Both / owner |
| Billing anchors/month-end, advance/arrears, partial periods/proration, paused/missed periods, draft discard and renewal rules | P08/P09 | Owner / both |
| TDS evidence, over-settlement and credits against paid invoices | P10/P11 | Owner / CA |
| MFA/recovery and production hosting, supported DB/runtime, backup/retention/RPO/RTO | Production | Owner / administrator / both |
| Production HTTPS, trusted proxies, rate-limit storage, deployment configuration and security verification | Production release | Both / administrator |
| Cross-browser, comprehensive accessibility, load and formal dependency license compliance review | Production release | Both / owner |

The original P01 system health/readiness contract gate has been resolved for the implemented foundation endpoints. New or changed module contracts still require joint approval before integration.

The original Node runtime alignment and package layout gate has been resolved for the P01 foundation. Future dependency decisions remain subject to review.

The original planning documentation and P01 authorization gates were resolved before implementation. They do not authorize P02.

Public repository authorization is not permission to publish confidential data. Follow the mandatory publication-security procedure for every commit and push. Do not publish credentials, private infrastructure configuration, customer data, private source workbooks or other restricted material.

No external database installation or changes to existing XAMPP configuration are authorized by this register. Any exception requires separate approval. Local development configuration does not constitute production security approval.

## 4. P01 formal closure and P02 authorization

| Gate | Status |
|---|---|
| FC-01 - Independent cross-review | Completed |
| FC-02 - API contract verification and coordinated integration | Completed |
| FC-03 - Controlled implementation PR review and merge | Completed |
| FC-04 - Final combined regression and repository verification | Completed; accepted 5 December 2026 |
| FC-05 - Documentation consolidation and formal closure | In progress |
| P01 formal acceptance | Pending documentation review, merge and explicit acceptance |
| P02 implementation authorization | Not granted |

P01 implementation activities: 18/18 completed. Combined automated regression: 185/185 passed. These results do not imply complete business functionality, numeric code coverage or production readiness.

The documentation branch is restricted to the approved eleven documentation files. No application source, dependency or migration changes are authorized during FC-05. Preserve existing feature branches and local backups until separately authorized cleanup.

P02 may begin only after formal P01 closure and explicit authorization. Review P02-specific requirements and dependent technical observations before coding or installing new dependencies.

## 5. Decision maintenance rules

- Preserve historical approvals and evidence when updating this register.
- Record new decisions with date, owner, scope, approval status and supporting evidence.
- Distinguish approved design, implemented behavior, verified results and outstanding acceptance.
- Do not invent unresolved financial rules.
- Gate only dependent work; unrelated approved work may proceed once authorized.
- Do not treat deferred technical observations as permission to change source code.
- Detailed contracts and SQL migrations require review for each applicable module.
- Keep confidential operational values in authorized private records, not in the public repository.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

Test-only migration and restricted grants were explicitly approved and completed. Stage 4 temporary fixtures were authorized and removed. Development/production migration, destructive recovery and Git publication require separate approval.
