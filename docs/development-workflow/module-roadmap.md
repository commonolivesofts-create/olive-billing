# Implementation roadmap

Status snapshot: 7 December 2026.

Step 3.8 approved on 28 November 2026. P00 is planning (Steps 3.1-3.9 plus Phase 4/5 workflow sign-off), P01-P13 implementation and release. All 29 MVP entries remain mapped to the approved roadmap. The requirement mapping, phase sequence, dependencies and acceptance gates are unchanged.

P00 planning is complete. P01 application foundation implementation and combined regression verification are complete. Formal P01 acceptance remains pending completion of FC-05, reviewed documentation merge and explicit acceptance. P02 implementation is not yet authorized.

## 1. Approved phase sequence and current status

| Phase | Activity | Requirement | Dependencies | Status |
|---|---|---|---|---|
| P00 | Planning | - | - | Completed; planning baseline approved |
| P01 | Application foundation | 2 | P00 | Implementation complete; formal closure pending |
| P02 | Authentication and security | 1 | P01 | Not started; awaiting authorization |
| P03 | Company and billing settings | 3-7 | P02 | Not started |
| P04 | Master data | 8-10 | P03 | Not started |
| P05 | Invoice drafts and calculations | 11-14 | P04 | Not started |
| P06 | Invoice issuance and IRN | 15-16 | P05 | Not started |
| P07 | PDF and email | 17-18 | P06 | Not started |
| P08 | Recurring billing plans | 19-20 | P07 | Not started |
| P09 | Billing cycles and continuity | 21-23 | P08 | Not started |
| P10 | Payments and outstanding | 24-25 | P06, P09 | Not started |
| P11 | Credit/debit notes | 26-27 | P06, P07, P10 | Not started |
| P12 | Dashboard and history | 28-29 | P09-P11 | Not started |
| P13 | Production release | All 29 | P00-P12 | Not started |

There are 14 phases in total, including P00 planning and 13 implementation and release phases. One of the 13 implementation and release phases is technically complete (7.69% by phase count). This is not a measure of development effort, accepted business functionality or delivery time.

## 2. P01 implementation and closure status

| Item | Status |
|---|---|
| Backend implementation | 9/9 activities completed |
| Frontend implementation | 9/9 activities completed |
| Backend automated regression | 32/32 passed |
| Frontend automated regression | 153/153 passed |
| Combined automated regression | 185/185 passed |
| Implementation pull requests | PR #2 and PR #3 reviewed and merged into develop |
| FC-01 through FC-04 | Completed; FC-04 accepted on 5 December 2026 |
| FC-05 | Documentation consolidation and formal closure in progress |
| P01 formal closure | 4/5 closure stages completed (80%); acceptance pending |
| P02 authorization | Not granted |

Accepted P01 application implementation baseline:

`8b64fc3f8a749c51992fe48e0ffe48ee72e836c2`

The implementation baseline was reverified against remote develop on 7 December 2026. Documentation changes must preserve that application baseline. The P01 test pass rate applies to executed tests; numeric source-code coverage was not measured. Final ITSAZZ branding approval, production deployment and business module acceptance remain outstanding.

See [Shared progress tracker](progress-tracker.md) and [P01 closure report](p01-closure-report.md) for detailed evidence and limitations.

## 3. Approved milestones

- P07: One-time invoice, PDF and email.
- P09: Recurring billing and continuity.
- P12: Complete settlement and reporting.
- P13: Production acceptance.

These milestones remain unchanged. No delivery estimates have been assigned.

## 4. Gate by phase

| Phase | Acceptance gate |
|---|---|
| P00 | Approved planning documentation and development workflow. |
| P01 | Fresh setup/build, isolated migrations, health/readiness. |
| P02 | Login, CSRF and session tests. |
| P03 | Company configuration, numbering and email settings. |
| P04 | Master validity and duplicate prevention. |
| P05 | Draft editor, server decimal/tax calculations. |
| P06 | Numbering, immutable snapshots, applicable IRN and cancellation. |
| P07 | Private PDF and controlled email retry. |
| P08 | Plan schedule validation. |
| P09 | Unique cycle, missed period recovery and renewal history. |
| P10 | Settlement and reversal. |
| P11 | Linked corrections and balance. |
| P12 | Reconciled currency-separated summaries and export. |
| P13 | Regression, security, backup restore, UAT and production configuration. |

Conditional statutory cases cannot be marked accepted without approved treatment. A phase is accepted only after actual API integration, tests and reviewed merges; the design phase uses document approval. Formal acceptance requires the applicable closure evidence and explicit approval. Do not mark unverified acceptance gates as passed.

P01 foundation verification has been accepted through FC-04. Detailed limitations and remaining verification obligations, including migration recovery and production-specific checks, are recorded in the closure report and technical observations. This roadmap does not independently certify every future deployment or migration scenario.

## 5. Next phase authorization

P01 began with BE-01.01 and FE-01.01; the complete foundation task history is maintained in the progress tracker. Exact subsequent task IDs and module contracts must be reviewed at each phase.

Before P02 implementation:

1. Complete FC-05 documentation review, publication security checks and reviewed merge into develop.
2. Record explicit P01 formal acceptance.
3. Review the approved P02 authentication requirements, database design, API contracts and security controls.
4. Review dependent findings in [Technical observations](technical-observations.md) and outstanding gates in the [Decision register](decision-register.md).
5. Approve backend and frontend task allocation, required dependencies and development branches.
6. Confirm the synchronized develop baseline and obtain explicit implementation authorization.

No P02 coding or dependency installation is authorized by this document. Preserve the existing implementation branches until cleanup is separately authorized.

The approved 29-entry MVP scope remains unchanged. Inventory, product, supplier and purchase management remain outside that scope. No additional functionality or phase reordering is authorized by this roadmap update.

## BE-02.02 status update — 9 December 2026

The historical P01 snapshot above is retained for traceability. PR #4 is merged in the inspected branch ancestry; explicit formal P01 acceptance is not established by this inventory alone. The owner separately authorized BE-02.02 test-only migration, grants and live persistence testing. This limited authorization supersedes earlier pending-authorization statements for that task only. Full P02 integration, development migration and publication remain gated.

P02 backend persistence task BE-02.02 is technically verified; full authentication and integration gates remain open. No change to phase sequence or approved scope.
