# Shared technical documentation index

Status snapshot: 7 December 2026.

## 1. Documentation baseline

The original planning documentation baseline was established on 28 November 2026 for Step 3.9 review. The original workbook was directly inspected: 29 entries, source fields and rules are mapped in the requirements and database documents. The approved MVP scope and requirement mappings remain unchanged.

Prior approved decisions override the older guide where they differ, including horizontal navigation, develop-based feature branches and XAMPP MariaDB for local development.

P01 application foundation implementation and combined regression verification are complete. FC-04 was accepted on 5 December 2026. Formal P01 closure remains pending FC-05 documentation approval, reviewed merge and explicit acceptance. P02 implementation is not yet authorized.

## 2. Implementation and documentation references

| Reference | Evidence |
|---|---|
| Planning documentation | PR #1 |
| Backend foundation | PR #2 |
| Frontend foundation | PR #3 |
| Accepted combined implementation baseline | `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2` |
| Combined automated regression | 185/185 passed (32 backend, 153 frontend) |
| Documentation closure branch | `docs/p01-foundation-closure` |
| Formal P01 acceptance | Pending |

The combined implementation baseline was reverified against remote develop on 7 December 2026. The FC-05 documentation changes must preserve the accepted application source, dependencies, API schemas and SQL migrations.

## 3. Requirements

- `docs/requirements/mvp-scope.md` - Approved MVP scope and requirement mapping.

## 4. Architecture

- `docs/architecture/application-architecture.md` - Application architecture, stack, boundaries and implementation status.
- `docs/architecture/ui-ux-standards.md` - Approved UI and UX standards.
- `docs/architecture/security-architecture.md` - Security architecture, implemented foundation controls and future security gates.

## 5. Database

- `docs/database/database-design.md` - Approved database design.
- `docs/database/data-dictionary.md` - Planned data entities and field definitions.
- `docs/database/relationships.md` - Approved entity relationships.
- `docs/database/migration-guide.md` - Migration standards, execution controls and recovery procedures.

## 6. API contracts

- `docs/api-contracts/api-standards.md` - Shared REST API standards.
- `docs/api-contracts/error-codes.md` - Standard error codes and response handling.
- `docs/api-contracts/authentication.md` - Planned authentication contract; implementation subject to P02 authorization.
- `docs/api-contracts/modules/system.md` - Implemented P01 health and readiness API contract and verification evidence.
- `docs/api-contracts/openapi.yaml` - Foundation OpenAPI specification, reviewed and validated during FC-02.

## 7. Development workflow and acceptance

- `docs/development-workflow/module-roadmap.md` - Approved phase sequence, requirement mappings, dependencies and acceptance gates.
- `docs/development-workflow/progress-tracker.md` - Implementation progress, task evidence and formal acceptance status.
- `docs/development-workflow/git-and-review.md` - Shared Git workflow and review requirements.
- `docs/development-workflow/decision-register.md` - Historical approvals, resolved decisions and outstanding gates.
- `docs/development-workflow/publication-security.md` - Mandatory public repository publication controls.
- `docs/development-workflow/p01-closure-report.md` - Consolidated P01 implementation, verification and closure evidence.
- `docs/development-workflow/technical-observations.md` - Consolidated technical findings, priorities and resolution gates prepared during FC-05.04.

The two closure documents supplement the shared tracker and decision register. Their inclusion does not independently establish formal phase acceptance.

## 8. Documentation maintenance and publication

- Keep the approved scope, historical decisions and verified evidence traceable.
- Distinguish approved design from implemented and tested functionality.
- Update the tracker and relevant module contracts when authorized changes are verified.
- Final per-module contracts and detailed DDL remain subject to the respective implementation gates.
- No private workbook is included. Company authorization covers sanitized public documentation and code only; actual confidential information remains private.
- Repository ignore rules and safe example configuration are maintained separately.
- Mandatory security review is required before publication, including documentation-only commits and pushes.
- Complete FC-05 review and formal acceptance before authorizing P02 development.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

- [BE-02.02 technical acceptance record](be-02.02-acceptance.md) — current test-only persistence validation and remaining gates.
