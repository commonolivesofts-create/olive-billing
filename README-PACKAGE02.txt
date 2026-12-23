Olive Billing — Package 02 backend incremental handoff (P08–P09, MVP-19–23)
Baseline: 2bbd558929ad6797ceb413663f22801f566abac0
Expected local branch: feature/package02-recurring-billing
Extract into existing repository ROOT, not server. No npm ci needed: no dependency changes.
No .env, client files, prior migrations or unrelated planning documents replaced.
Read docs/api-contracts/modules/billing-plans.md and docs/development-workflow/package02-validation.md.
Run server typecheck/build/tests once, then authorized TEST migration 0006 and grants-test.sql.
Run scripts/package02/verify-test.ps1 (from server) via PowerShell; type TEST and enter TEST login password locally.
Verifier creates retained synthetic master/plan/draft records but never issues, sends email or consumes invoice sequence numbers.
Keep automatic generation disabled during verification; use targeted automatic-path verification in script.
Enable optional RECURRING_AUTO_DRAFTS=1 only after explicit scheduling policy and rollout approval.
Do not commit before live verification and staged security review; no develop/main merge or production migration.
