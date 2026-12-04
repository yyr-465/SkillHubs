# M2 — Workflow Capability Coverage

M2.0 specification based on published M1 commit `1ec5ea864760df34046b0b4b6c6487bf906d5510`.

## Product outcome

Given a concrete delivery goal and an imported V1 inventory, show the abilities each step calls for, the installed Skills worth checking, and the limits of the scan. The user decides what is covered, what is missing for this task, and what needs more checking. A confirmed gap produces a suggestion describing the ability to add. The suggestion uses the requirement label and intended outcome.

M2.0 delivers the specification, synthetic acceptance data, and implementation tasks. M2 starts with one built-in workflow and uses the existing V1 import boundary. Usage tracking, value ranking, automatic installation or removal, and cloud sync are outside M2 scope.

## First workflow

Deliver M1's local inventory JSON import and evidence navigation to public SkillHub Web. The table maps the recorded M1 steps to requirements and matching phrases designed for M2. [M1 scope and delivery sequence](m1-local-skills-inventory.md#delivery-sequence-and-acceptance) · [M1 execution record](m1-acceptance.md) · [Pages run](https://github.com/yyr-465/SkillHubs/actions/runs/43904737219)

| Step | Observed work and deliverable | M2 requirements |
| --- | --- | --- |
| `specify` | Defined the inventory journey, evidence, session privacy, and acceptance conditions. | Requirements specification |
| `contract` | Defined one validated V1 manifest for CLI export and Web import, including cross-record source and locator checks. | Schema validation |
| `scan` | Built read-only discovery and export. Corrected package detection when a directory named `SKILL.md` obscured a valid file. | Read-only filesystem scanning |
| `import-review` | Implemented JSON selection, invalid-import recovery, scan coverage, evidence inspection, and navigation to the installation. | Local file import, evidence navigation |
| `verify` | Compared scan and browser results with frozen synthetic expectations, checked session privacy and regressions, and recorded the separate user trial. | Synthetic fixture design, browser end-to-end testing, user acceptance testing. Translation configuration regression is optional when the adjacent translation feature is in scope. |
| `release` | Reviewed the exact candidate, verified its Pages build and deployment, then checked the served HTTPS build with the browser. | Pages release verification, browser end-to-end testing |
| `legacy-picker` | The old Catalog folder picker was checked separately in release QA. Its fallback passed. The formal Windows native-dialog recheck remained incomplete. | Native directory picker testing and optional folder import retry verification. Include the step when the old folder-picker behavior is part of the delivery goal. |

The contract precedes its scan and Web consumers. Freeze the fixture before comparing its expected results with production behavior. Local acceptance precedes release verification. Implementation and fixture preparation can overlap where their inputs are stable. A failed test can send work back to the affected step, as in the M1.9 package detection repair. The historical native-dialog limitation concerns the older Catalog picker. The M1 JSON file chooser passed its published review.

## Local analysis contract

The local operation receives the validated `InventoryManifest`, the built-in workflow definition, and the selected optional step IDs. Reuse the M1 import and validation path, including its 8 MiB input limit. An invalid replacement retains the last valid session. Workflow configuration ships with the app. Steps have stable IDs unique in the workflow, a label, an outcome, an `optional` boolean, and requirements. Requirements have stable IDs unique in their step, a label, an outcome, a `required` or `optional` priority, and search phrases. Each requirement has at least one phrase, and each phrase yields tokens after normalization. `(stepId, requirementId)` is the unit of review. A requirement ID can recur across steps.

The result carries `workflowId`, `inventoryGeneratedAt`, `scope`, and `steps` in workflow order. Scope contains the roots, diagnostics, `omittedDiagnostics`, `checkedInstallations` equal to `installations.length`, and `hasScanLimitations` derived below. A step carries `stepId`, `included`, and its requirement rows in definition order. An included row carries `requirementId`, `candidates`, and its `review` state. A candidate carries `installationId`, `evidence`, all `locations` in manifest order, optional `declaredCompatibility`, and `sameFileInstallationIds` listing other matching installations in this row with the same hash, in manifest order. An empty peer list is valid. Skipped steps are shown as skipped with an empty requirement list. In M2.1, all included rows return a pending review and `confirmedGaps` is empty. In M2.2, apply the user's decisions in the same session and derive `confirmedGaps` as step/requirement pairs in workflow order.

| Result data | Origin |
| --- | --- |
| Workflow, step, requirement identifiers and outcomes | Built-in workflow definition |
| Inventory date, source identity, kind, scope, status, diagnostics and omitted count | V1 `generatedAt`, `roots[]`, `diagnostics[]`, `omittedDiagnostics` |
| Checked installation count | V1 `installations.length` |
| Candidate installation | V1 `installations[].id` |
| Candidate location list | V1 `installations[].locations[]`, joined by `rootId` to V1 `roots[].id` for context. Keep every locator. |
| Candidate field evidence | V1 `name`, `description`, or `compatibility`, plus matched configured phrases |
| Same-file indicator | Candidate `skillMdSha256`, compared within a requirement row |
| Review status and confirmed gaps | User decisions in the current session |

## Candidate rules

1. Normalize each phrase and each present V1 `name`, `description`, and `compatibility` independently. Apply NFKC, lowercase with JavaScript `toLowerCase()`, then split on runs of characters outside Unicode letter, mark, and number categories. Discard empty tokens. A phrase matches a contiguous sequence of whole tokens in one field. Ship English phrases for the first workflow. A missing `compatibility` supplies zero hits.
2. Include an installation when any field matches any phrase. Return one candidate per installation per requirement. `evidence` contains one entry per hit field in the order `name`, `description`, `compatibility`, with the field key, the entire original field as `text`, and its `matchedPhrases` in definition order. Expose the declared compatibility separately when present, even when it contributed zero hits. Display a compatibility-only hit as **Match in declared compatibility**. Field matches indicate wording to inspect. Compatibility is free text. Agreement with the user's environment remains a manual check.
3. Keep manifest installation order. Matching names never merge installations. Where row candidates have equal `skillMdSha256`, display **Same SKILL.md hash** and the member locators. Equal hashes from a trusted scan indicate equal file bytes. Multiple locators on a single ID identify one candidate. Locations and file hashes supply context after a text match. Users may verify each candidate independently because scripts, references, and available tools can differ.
4. Search all valid installations, including those found under partial roots. Describe the selected roots using their original V1 `scanned`, `partial`, `missing`, `unreadable`, and `skipped_link` statuses. Show diagnostics and the omitted count. Set `hasScanLimitations` when any root has a status other than `scanned`, any diagnostic is present, or `omittedDiagnostics > 0`. Surface each applicable reason for the warning. A diagnostic on a `scanned` source is a reason to review the source details while keeping its original status. Every result is bounded by the imported snapshot, including all-`scanned` inputs. `kind` and `scope` describe the discovery source.
5. An empty candidate array leaves the row pending and shows the checked installation count, source statuses, and scan limits. Even a zero-installation, all-`scanned` manifest produces pending rows. A row with candidates also starts pending. A candidate may recur in multiple steps. Review decisions apply only to the selected row.

The M2.3 replay found browser testing leads whose descriptions said `browser automation` or `DevTools`. Both phrases now surface candidates for the local and deployed browser verification rows. A general reference to either term is a lead for review. The optional retry row describes preserving prior results and reporting failed files when a partial folder import is retried.

## Manual review

| Status | How it is set | What is retained in this session |
| --- | --- | --- |
| `pending` | Initial state, leave for later, or clear a decision. | Status for this step and requirement. |
| `confirmed_covered` | The user verifies that a Skill can provide the ability for this step in their environment. They may select a candidate or confirm manually after checking an installation the search missed or a source outside the declared scan. | `basis: "candidate"` and that row's `installationId`, or `basis: "manual"` with an optional V1 `installationId` when known. An unknown ID is never added. |
| `confirmed_gap` | The user verifies that the ability is relevant to the current goal and that they have checked the applicable sources and limitations and found no suitable Skill for the task. This may follow a zero-hit result or rejection of the candidates. Leave pending when they are still unsure. | Status and the two affirmative decisions `goalRelevant: true` and `availabilityChecked: true`. This record appears in the gap suggestions. |

One decision per included row. A user may revise or clear it. Every manual coverage decision represents the user's own verification. Scan limitations remain visible even after a user decision. An optional requirement can receive a decision. It enters gap suggestions only after the same explicit relevance and availability checks. Optional requirements do not affect a step's tally of required abilities. A skipped step has zero decisions and contributes zero suggestions. Turning it off clears its decisions, so re-inclusion begins pending. Changing the workflow or successfully replacing the manifest starts a fresh review, even if the selected file has the same timestamp or IDs. A failed or cancelled file selection keeps the current review. Clear, leave the inventory page, or refresh discards analysis and review, as with the M1 inventory session. Reuse the M1 snapshot revision and page-hide lifecycle for late file reads and back/forward cache restoration.

Review decisions describe suitability for the task. Process the imported metadata, workflow selections, evidence, and decisions in memory. Render metadata as text. Keep capability analysis out of network requests, browser persistence, telemetry, and logs. Display relative locators as supplied by V1. The fixtures are synthetic. Real trials keep manifests, file content, paths, and usage logs on the user's machine.

## Low-fidelity review flow

1. **Choose workflow.** From an active inventory select **Deliver local inventory import and evidence navigation**. Show the goal and steps. **Include legacy folder picker check** defaults off. The review starts with no decisions.
2. **Review step coverage.** Expand a step to see requirement rows, counts of required rows by user status, and an optional label where applicable. Keep the scope banner and a **View scan coverage** link visible at this level. The sample banner reads “Checked 7 installations in the imported inventory. 1 of 2 sources was partially scanned. Review 1 scan diagnostic.” For diagnostics alone, use “All selected sources are marked scanned. Review the scan diagnostics.” A plain scope banner works when `hasScanLimitations` is false.
3. **Open candidate evidence.** The contract row starts with “3 candidates · Pending review.” Open a candidate to see the exact field text, phrase, declared compatibility, and **View installation** for its M1 row and all source-relative paths. Show “Compatibility unknown” when the field is absent. Use the existing M1 installation focus behavior and provide a return to the review row within the same page session. An empty row starts with “No matching metadata in this inventory · Pending review.” Keep the search result label after the review status changes. Offer **Browse installations** for a user who wants to check an unmatched Skill, with a return to the review row. A skipped step reads “Optional step · Skipped.”
4. **Confirm or leave pending.** Offer **Confirm covered**, **Confirm gap**, and **Leave pending**. Covered supports a candidate selection or **I verified coverage manually**. The gap prompt asks the user to affirm “This ability is needed for this task” and “I checked applicable sources and scan limits and found no suitable Skill.” Both are required to save. Return to the requirement with the user status in view. Keep candidates and scope visible when reviewing a decision.
5. **View confirmed gaps.** Open the list to see the step, capability, and intended outcome for each confirmed gap. The sample reads “Confirmed gap · Pages release verification. Find a Skill that can verify the reviewed commit was built and deployed to the target Pages environment.” Selecting it returns to the originating row so the user can revise the decision. When the list is empty, show “No confirmed gaps yet.”

## Acceptance inputs and implementation

The synthetic [inventory](../qa/m2/inventory-v1.json), [workflow](../qa/m2/workflow.json), [analysis example](../qa/m2/analysis-example.json), and [independent hand-check](../qa/m2/expected.md) define the acceptance inputs and outcomes. The [implementation tasks](m2-implementation.md) set the phase gates.
