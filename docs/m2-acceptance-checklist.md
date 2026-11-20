# M2 Acceptance Checklist (DRAFT — NOT SIGNED)

Project: SkillHub-M2
Candidate: working tree at 1ec5ea8 + uncommitted M2 changes
Date: 2026-11-20
Status: DRAFT; Automated PASS only; Browser and Human acceptance NOT RUN.

## 1. Feature matrix

| Feature | Evidence | Status |
|---|---|---|
| M2.1 local matcher + built-in workflow | tests/inventory-workflow.test.ts | PASS (automated) |
| M2.2 review session UI/states/gaps | tests/inventory-workflow-review.test.ts | PASS (automated) |
| M2.2 real Edge review flow | qa/m2/edge.mjs | NOT RUN |
| M2.3 real software delivery task | none | NOT RUN |
| Privacy: 0 requests / 0 storage | qa/m2/expected.md, Edge | NOT RUN this round |
| Production build | pnpm run build:web | NOT RUN this round |
| Rust/Tauri regression | cargo test | NOT RUN this round |
| M2 commit / CI | git status 17; no m2 commit | MISSING |
| User sign-off | none | NOT SIGNED |
| Release approval | none | NOT APPROVED |

Automated evidence: 15/15 tests PASS (2026-11-20, node --test inventory-workflow tests).

## 2. Acceptance prerequisites

1. Commit M2 work on m2-workflow-coverage in the app repository (requires authorization).
2. Run qa/m2/edge.mjs against a fresh production build.
3. Run pnpm run build:web and cargo test.
4. Add M2 CI (the current pages workflow only triggers main).
5. Execute M2.3 with a real user software delivery task.
6. Record the user's own sign-off; the Agent must not sign.

## 3. M2.3 user trial steps

1. Prepare a real V1 inventory from the user's own local Skills.
2. User identifies the goal, workflow steps and needed abilities before analysis.
3. Import the V1 file; verify the reported counts and at least one candidate/locator.
4. Compare unreported abilities or unsuitable candidates with the user's independent expectations.
5. Record any confirmed gap; explicitly record when no gap is found.
6. User explains scan limits and each confirmed/pending row.
7. Any discrepancy that blocks the task is fixed and rerun against the synthetic fixture and the real case.
8. Record only consented non-identifying observations and the sign-off.

## 4. Status definitions

- Automated PASS: tests ran and passed.
- Browser PASS: real Edge run passed and evidence retained.
- Human Acceptance: a real user completed the trial and signed.
- Release Approval: an authorized release owner approved the candidate.

None of Browser PASS, Human Acceptance or Release Approval is claimed here.

## 5. Blocking conditions

- No M2 commit.
- No M2 CI.
- No m2-acceptance.md signed record.
- Edge/browser and build not run this round.
- M2.3 real task not executed.

## 6. Evidence

- tests/inventory-workflow.test.ts
- tests/inventory-workflow-review.test.ts
- qa/m2/expected.md
- qa/m2/edge.mjs
- docs/m2-workflow-coverage.md
- docs/m2-implementation.md
- docs/m2-review-integration.md
