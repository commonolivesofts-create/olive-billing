# P01 technical observations and follow-up register

Status snapshot: 7 December 2026.

## 1. Purpose and baseline

This register consolidates findings from P01 implementation, independent cross-review (FC-01), API contract verification (FC-02) and combined regression verification (FC-04). It supplements the [P01 closure report](p01-closure-report.md), [progress tracker](progress-tracker.md) and [decision register](decision-register.md).

Accepted application implementation baseline: `8b64fc3f8a749c51992fe48e0ffe48ee72e836c2` (PR #2 and PR #3 merged into develop).

All 18 foundation implementation activities are complete. All 185 executed automated regression tests passed (32 backend and 153 frontend). No unresolved blocking defect was identified for FC-04 acceptance on 5 December 2026. Formal P01 closure and P02 implementation authorization remain pending.

This register is based on recorded reviews and developer verification evidence, not a new source audit, test run or production security assessment.

## 2. Classification and maintenance

- Resolved: correction or agreed clarification verified for the recorded baseline.
- Open: improvement or acceptance requirement outstanding.
- Verify: potential defect or incomplete evidence requiring targeted investigation; not necessarily a reproduced defect.
- High: prioritize before dependent security, data integrity or release activity.
- Medium: review before dependent functionality or the stated acceptance gate.
- Low: planned refinement or maintenance improvement.

Priorities and follow-up gates are proposed planning classifications for developer and owner review. They do not change approved requirements or authorize implementation. High priority does not by itself mean a current P01 blocker. Existing stricter approved gates take precedence.

Original frontend Group A IDs FE-R01 through FE-R04 are retained. Group B/C findings previously used overlapping IDs; unique IDs FE-R05 through FE-R12 are assigned below. Backend and shared findings receive new identifiers for consolidation.

## 3. Frontend review observations

| ID | Priority | Status | Finding and follow-up | Owner | Proposed resolution gate |
|---|---|---|---|---|---|
| FE-R01 | Medium | Resolved | HTTP 500 was eligible for automatic retry in the earlier baseline. Corrected in b31c9d8: at most one eligible transient GET retry, no HTTP 500 or mutation retries. Targeted and combined regression passed. | Frontend developer | Completed in FC-02 before PR #3 merge |
| FE-R02 | Medium | Open | Response-body request ID can take precedence over the header without checking consistency. Define safe mismatch handling and add regression tests without losing correlation. | Both developers | Before protected business API integration; review in P02 |
| FE-R03 | Medium | Open | API error details retain server-provided field messages. Define safe field mapping and display with generic fallbacks for unexpected fields or messages; do not expose internal diagnostics. | Both developers | Before P02 forms consume server validation errors |
| FE-R04 | Low | Open | Refetch on reconnect is disabled. Confirm intentional behavior and provide appropriate recovery mechanisms. Do not enable automatic mutation replay. | Frontend developer | Review in P02 query/session design |
| FE-R05 | Low | Open | Foundation dashboard contains placeholder technology and phase information. Replace with approved business content; do not count placeholder UI as integrated functionality. | Frontend developer | P12 dashboard acceptance |
| FE-R06 | Low | Open | Application name is hardcoded in AppHeader. Centralize approved display configuration when branding is finalized. | Frontend developer | Final branding approval |
| FE-R07 | Medium | Verify | A pending asynchronous confirmation result may affect a newly opened confirmation if the parent closes and reopens the dialog before completion. Reproduce or rule out stale-result behavior; isolate operation state if required. | Frontend developer | Before financial confirmation actions |
| FE-R08 | Low | Open | Confirmation message is not explicitly associated with the dialog's accessible description in the reviewed component. Verify and improve accessible naming and description as needed. | Frontend developer | Dependent dialog acceptance; comprehensive accessibility before release |
| FE-R09 | Medium | Open | Consuming pages must handle form submission failures and server validation explicitly. Establish safe shared patterns and test failure, retry and duplicate-submit behavior. | Frontend developer | P02 and subsequent protected forms |
| FE-R10 | Low | Open | Pagination clamps the displayed page; consumers must synchronize the requested page when record counts change. Test filter, deletion and empty-page transitions when applicable. | Frontend developer | First dependent paginated business list |
| FE-R11 | Medium | Open | Browser automation covered Chromium only. Agree supported browser matrix and verify relevant behavior. | Frontend developer | P13 production release |
| FE-R12 | Medium | Verify | Final automated live integration covers successful system communication. Earlier developer integration checks covered failure and recovery, and automated readiness failure tests exist. Final local FC-04 checks did not repeat real database failure/recovery on both machines. Expand automated live failure/recovery coverage as appropriate; distinguish simulated from real failures. | Both developers | Dependent integration acceptance; P13 recovery verification |

## 4. Backend review observations

| ID | Priority | Status | Finding and follow-up | Owner | Proposed resolution gate |
|---|---|---|---|---|---|
| BE-R01 | High | Open | Readiness checks migration 0001 only. Extend required migration verification as new schema dependencies are introduced; test missing, pending and invalid states. | Backend developer | Each dependent migration, starting with P02 |
| BE-R02 | Medium | Open | Readiness reads and hashes the required migration file on each check. Consider validated checksum caching while preserving integrity checks; review deployment packaging. | Backend developer | Production readiness/load verification |
| BE-R03 | Medium | Verify | Required migration file reading precedes database readiness error handling and deadline scope. A missing or unreadable file can produce an internal error instead of the normal unavailable response. The 3000 ms database deadline does not cover file reading/hashing. Confirm desired contract and test before changing behavior. | Backend developer | Before expanding readiness contract or production deployment |
| BE-R04 | High | Open | Runtime pool date conversion settings do not establish database session timezone or strict SQL mode. Migration runner sets session settings for its own execution. Verify and enforce approved runtime UTC and SQL-mode policy on pooled connections; test date-sensitive behavior. | Backend developer | Before date-sensitive functionality; review in P02 |
| BE-R05 | High | Open | Local development account configuration is not approved least-privilege production configuration. Review restricted runtime accounts, separate migration privileges and environment isolation. Do not publish local credentials or connection details. | Backend developer / Administrator | Review in P02 planning; resolve before protected business data is introduced; mandatory before production |
| BE-R06 | High | Open | Local database listener exposure requires review against the approved private-development boundary. Restrict access to authorized scope and verify without disrupting unrelated services. Existing infrastructure changes require separate approval. | Backend developer / Administrator | Review promptly; before any non-local access and production |
| BE-R07 | Medium | Verify | During FC-04 a startup attempt returned to the prompt while an earlier backend process served requests. After stopping that process, the restarted backend remained running and final probes passed. Port conflict is suspected, not proven. Verify accurate startup logging, listen-error handling and nonzero failure exit behavior with a controlled test. | Backend developer | Before production; review at next foundation maintenance gate |
| BE-R08 | Medium | Open | Production proxy trust and rate-limit behavior require deployment-specific configuration. Current general API rate limiting uses an in-memory store. Review trusted proxies, shared storage where required and module-specific limits. | Backend developer / Administrator | P02 authentication limits; production proxy and store before release |

## 5. Shared contract and operational observations

| ID | Priority | Status | Finding and follow-up | Owner | Proposed resolution gate |
|---|---|---|---|---|---|
| SH-R01 | Medium | Resolved | Foundation malformed JSON, oversized JSON and unsupported encoding/charset standards reviewed: HTTP 400, 413 and 415 use BAD_REQUEST; applicable tests passed. Broader media-type validation remains module-specific and is not established by these tests. | Both developers | FC-02 contract verification completed |
| SH-R02 | Low | Resolved | The original API standards file-transfer section said no endpoint was implemented. FC-05 clarified that file-transfer and runtime Swagger serving endpoints remain planned while the two system endpoints are implemented. The clarification was verified during consolidated documentation review; publication and merge remain pending. | Both developers | FC-05 documentation clarification verified |
| SH-R03 | High | Open | Production same-origin reverse proxy, HTTPS, private backend/database access and actual serving-layer security headers remain unverified. Development proxy success does not establish production deployment acceptance. | Both developers / Administrator | P13 production release |
| SH-R04 | Medium | Open | Original ITSAZZ reference, approved logo, palette and final visual verification remain outstanding. Foundation design tokens are implemented but final branding is not accepted. | Frontend developer / Owner | Final UI acceptance |
| SH-R05 | Medium | Open | Non-blocking dependency installation script warning involving esbuild was recorded. Installation, builds and regression passed. Review approved lifecycle script policy before future dependency changes; do not broadly enable scripts or change dependencies for documentation closure. | Both developers | Next dependency review |
| SH-R06 | Medium | Open | Formal dependency license and attribution compliance review remains outstanding, including applicable transitive obligations. Installation and npm security audits do not establish license compliance. | Both developers / Owner | Before release; review new dependencies before approval |
| SH-R07 | Medium | Open | Numeric code coverage was not measured. The 185/185 result is an executed-test pass rate only. Agree meaningful coverage requirements and measure when authorized; do not invent a percentage. | Both developers | Future test strategy review and release acceptance |
| SH-R08 | Medium | Open | Comprehensive accessibility, load and production recovery testing remain outstanding. Foundation tests do not establish full accessibility, performance or recovery acceptance. | Both developers / Administrator | P13 release; relevant checks in dependent phases |
| SH-R09 | Medium | Open | Branch protection, required reviewer enforcement and CI configuration/status remain subject to administrator verification. Manual reviewed merges were used for P01; do not claim automated CI acceptance. | Company administrator / Both developers | Before relying on enforced shared workflow; release verification |
| SH-R10 | High | Open | Production security and operational gates remain outstanding, including supported runtime/database, private storage, approved backup and restore, recovery objectives and security tests. Authentication, CSRF, sessions and financial integrity controls require their own module acceptance. | Both developers / Administrator / Owner | Dependent module gates and P13 release |

## 6. Follow-up before P02 implementation

Review BE-R01, BE-R04, BE-R05, BE-R06, BE-R08, FE-R02, FE-R03, FE-R04 and FE-R09 during P02 planning. Determine which findings affect authentication schema readiness, session timestamps, least privilege, private development access, authentication rate limits, request correlation, safe validation and client session/error handling. Include approved corrective work in the relevant task plan and verify before accepting dependent functionality.

This review does not authorize P02, require unrelated foundation refactoring or move production-only work into P02 without approval. Preserve outstanding business and security decisions in the decision register.

## 7. Resolution evidence and publication rules

For each future resolution record the observation ID, approved scope, owner, date, affected files, verification results, commit/PR reference and acceptance decision. Potential defects require reproduction or documented evidence before being marked confirmed. Close observations only when stated acceptance evidence is available; retain history.

No additional application regression run or source modification was performed to prepare this register. Existing npm audit and Gitleaks results apply only to recorded checks and baseline. No confidential local infrastructure values, credentials, private data or raw logs belong in this public document. Follow mandatory publication-security gates before every commit and push.

FC-05 is documentation-only. Preserve the accepted implementation baseline and existing feature branches. Formal P01 acceptance and P02 implementation authorization remain pending.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

BE-R01 and BE-R03: corrected for both required migrations and migration-file failure handling. BE-R04: runtime UTC and strict SQL modes verified on pooled test connections. BE-R05: isolated test runtime/migration accounts verified; development and production gates remain open. Other historical observations remain unchanged. See [acceptance record](be-02.02-acceptance.md).
