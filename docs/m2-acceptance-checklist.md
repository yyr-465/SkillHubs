# M2 Acceptance Checklist

**Current status (2026-12-04): M2.3 accepted by the user.** Hosted CI and release approval remain pending.

## 2026-12-04 candidate verification

Candidate: `331d3b5fbe0981a9ce728d67bc5f43cc8806d228` on `m2-workflow-coverage`.
Commands ran from `SkillHub-M2/` on Windows with Node 24.18.0.

| Check | Command | Result |
| --- | --- | --- |
| Inventory and workflow | `node --test tests/inventory-*.test.ts` | Exit 0. 35 passed, including all 15 M2 cases. One directory-link case skipped because this process cannot create the link. |
| Inventory types | `node node_modules/typescript/bin/tsc -p local-agent/tsconfig.json` | Exit 0. |
| Web production build | `node scripts/generate-catalog.mjs`, `node node_modules/typescript/bin/tsc -b`, then `node node_modules/vite/bin/vite.js build` | All exited 0. Eight Catalog entries regenerated without changing the tracked snapshot. |
| Translation-enabled build | `node node_modules/vite/bin/vite.js build --outDir dist-ssr/m22-translation` with `VITE_TRANSLATION_API_URL=https://translation.example.invalid` | Exit 0. |
| Other Web checks | `node --test tests/web-regressions.test.ts`, `node tests/readme.test.ts`, `node --test tests/catalog.test.mjs worker/test/worker.test.ts`, Worker types, and oxlint | All exited 0. Lint reported 19 warnings. |
| Rust regression | `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml` | Exit 0. 48 passed. |
| M2 default and translation Edge runs, M1 Edge regression | `node qa/m2/edge.mjs`, `node qa/m2/edge.mjs --build dist-ssr/m22-translation --translation`, `node qa/m1/edge.mjs` | Initial managed-shell runs each exited 1 at `Page.enable` before the browser assertions. The Windows host reruns below supersede this result for browser acceptance. |

The pnpm wrapper attempted a dependency refresh that failed with `EPERM` while registering a project symlink. The commands above ran the same checks directly against the installed dependencies.

### Windows host rerun

User-provided terminal evidence from `SkillHub-M2/`, Edge 158.0.4370.45, Node 24.18.0, x64:

- M2 default build and translation-configured build both exited 0. Each passed all four width-and-locale combinations (1440 and 390 px, English and Chinese), with seven review actions and zero network requests and storage operations in each observed window.
- M2 verified optional step behavior, row isolation, scan diagnostics and empty inventory, literal evidence, cancelled and invalid import, manifest replacement, rejection of late reads after clearing or leaving, and reload. Browser back and forward both restored from cache with `pageshow.persisted=true`.
- M1 Edge regression exited 0. Inventory and legacy flows passed, with zero inventory network requests and storage operations. CLI timings were 558, 393 and 462 ms. Edge import timings were 31, 23 and 23 ms.

M2.2 browser acceptance passed on the Windows host. The M2.3 real-task trial and user sign-off remain pending. M2 CI and release approval are also pending.

### M2.3 real-data replay, 2026-12-04

Replayed the SkillHub local-folder retry change. Before inspecting the inventory, identified partial-failure fixture design, browser verification of retry results, and feedback checks as task needs. Included the built-in workflow's optional native folder picker step.

- The production import function accepted the real V1 snapshot. It contained 126 installations from one partial source. Of 1,000 retained diagnostics, 999 were skipped links and one was invalid front matter. Another 863 diagnostics were omitted by the report limit.
- The production matcher returned zero candidates across all 12 included requirements. A manual metadata check found two browser verification leads via the terms `DevTools` and `browser automation`. Both records resolved to existing local files, and the production review module accepted the manual coverage decision for the browser testing row in an isolated in-memory check. This verifies the manual route, while suitability for the full task still requires user review.
- No missing capability was confirmed. The partial scan limits any claim about what is installed. The built-in workflow also lacks a requirement that directly describes verifying retry results and failure feedback.
- Computer Use could not initialize because its managed runtime reported `Managed execution requires a usable CODEX_CLI_PATH` before window access. The real-data replay ran through the production import, matching and review modules locally. Real-data browser interaction and user sign-off remain pending. No original manifest content or local paths are recorded here.

### M2.3 follow-up verification, 2026-12-04

The working-tree candidate adds the two browser phrases from the first replay and an optional folder-import retry requirement. Replaying the same real inventory through the production modules gave 126 installations, 125 distinct file contents and one partial source. The browser verification row returned two pending candidates. Each displayed one locator, and both locators resolved to existing files under the selected source. A simulated in-memory review could mark the chosen candidate covered. The retry requirement had zero candidates and stayed pending. The replay confirmed no gap.

- `node --test tests/inventory-*.test.ts tests/web-regressions.test.ts tests/catalog.test.mjs` exited 0. 39 passed and one directory-link case was skipped because link creation was unavailable.
- Inventory and app type checks, lint, Catalog generation, default and translation-configured Web builds, and `cargo build --offline --locked --manifest-path src-tauri/Cargo.toml` exited 0. The Rust test command exited 0 with 48 passing tests. The tracked Catalog snapshot stayed unchanged.
- The new M2 GitHub Actions workflow passed a local YAML and trigger check. It runs inventory tests, Web regressions and a production build on the candidate branch and relevant pull requests. A hosted Actions result is still pending.
- The current candidate's synthetic and real-manifest Edge attempts each exited 1 at `Page.enable` before application assertions. The earlier Windows host passes apply to the previous revision. Use the [local Edge instructions](../qa/m2/README.md) to rerun the revised candidate and retain counts only. User sign-off remains pending, followed by candidate review, hosted CI and release approval.

#### Revised candidate Windows host rerun

User-provided output from Edge 158.0.4370.45 and Node 24.18.0 shows that both synthetic runs passed. All four width-and-language combinations per build reported zero network requests and storage operations. Back and forward cache restoration passed in both builds.

The first real-manifest run reached candidate detail verification and failed with a combined details/evidence/navigation error. The runner now waits for React to mount the candidate details after the browser opens the disclosure element, as the synthetic runner already did. It checks the evidence and locators separately from navigation and reports only the failing stage. The fix changes the test runner only, so both host-tested builds were reused.

The user's follow-up Windows host run reported `realTrial: "pass"` on Edge 158.0.4370.45. The browser imported 126 installations, displayed 2 browser verification candidates, checked 1 locator and the return navigation, kept the limited-scan indicator visible, and recorded zero network requests and storage operations during the observed flow. This completes the revised candidate's browser evidence.

The user replied “签收” to the M2.3 acceptance request on 2026-12-04. This records acceptance of the real-task trial. The sign-off did not identify a preferred candidate or confirm any capability gap. The retry verification requirement remains pending because the inventory covered only a partial source.

## Historical checklist from 2026-11-20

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
