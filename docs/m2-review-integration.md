# M2.2 Inventory Review Integration

The validated manifest, built-in workflow, and frozen acceptance examples define the inputs. The inventory page owns the review session. `InventoryResults` remains keyed by the revision of the last successful import, and the existing inventory reader and page lifecycle own replacement and teardown. [Coverage specification](m2-workflow-coverage.md) · [Independent expectations](../qa/m2/expected.md)

| Input or event | Transition | Acceptance evidence |
| --- | --- | --- |
| User selects the built-in workflow | Analyze the active snapshot with optional steps off. All included rows start pending. | Frozen fixture opens with 7 installations, 2 sources, 1 diagnostic, and zero gap suggestions. |
| User confirms coverage from a candidate | The current included row must contain the chosen installation ID. Save a decision for that step and requirement pair. | Reject a candidate from another row. Verify the two browser testing rows independently. |
| User confirms coverage manually | Accept a known V1 installation ID or no ID. Save the user's decision for this row. | Browse the installations from a no-hit row, return to it, and confirm coverage. |
| User confirms a gap | Require affirmative goal relevance and availability checks. Derive suggestions from the current decisions in workflow order. | Both checks are required to save. Replay the frozen actions and find one suggestion linked to the release verification row. |
| User changes or clears a decision | Replace the row's decision or restore pending. Recompute required counts and suggestions. | Revision removes the previous suggestion. Optional requirements stay outside the required tally. |
| User skips an optional step | Clear that step's decisions. Re-inclusion starts pending. | Toggle the legacy picker step while another step has an active decision. |
| User cancels or selects invalid input | Keep the successful snapshot and review. | Compare existing decisions after cancel and invalid import. |
| User selects a valid file, including the same file | Mount a fresh session from the new successful snapshot revision. | The same manifest can be selected twice and clears the prior review. |
| Clear, route exit, reload, or page hide | Dispose the snapshot and its decisions with the existing M1 revision guards. | Test reload, real back/forward restoration, and delayed reads after clear and exit. |

The state module exports `WorkflowReviewAddress`, `WorkflowReviewDecision`, `WorkflowReviewDecisions`, `getWorkflowReview`, `applyWorkflowReview(decisions, { analysis, manifest }, address, decision)`, `clearWorkflowStepReviews`, and `getConfirmedWorkflowGaps`. Decisions are an immutable map keyed by step ID and then requirement ID. The state module validates the addressed included row, candidate membership, manual installation membership, and both gap confirmations against current input. The page keeps optional step selection and decisions in the snapshot session.

The M1 inventory is the visual reference. Reuse its card boundaries, semantic colors, typography, container spacing, keyboard focus styles, and existing Lucide icons. Use the synthetic example for visual acceptance at 1440 px and 390 px in English and Chinese. Check readable original evidence, both locators on the multi-source installation, compatibility-only evidence, optional and skipped states, and reachable actions. Installation navigation uses the M1 focus path. Returning from installations or a gap suggestion focuses the original review row.

| Owner | Files | Verification |
| --- | --- | --- |
| State | `src/lib/workflowReview.ts`, `tests/inventory-workflow-review.test.ts` | Replay frozen actions and test rejected or cleared decisions in Node 22. |
| Web | `src/pages/Inventory/`, `src/i18n/en.json`, `src/i18n/zh.json` | Integrate with the successful snapshot and reuse the existing installation and scan coverage views. |
| QA | `qa/m2/edge.mjs` and supporting QA files | Import through the real file input in production Edge. Observe requests and browser storage without blocking operations. Run default and translation-configured builds and inspect screenshots. |
| Lead | This integration specification and `MEMORY.md` | Audit frozen hashes and Git scope, run full checks and existing M1 Edge/Catalog checks, reconcile findings, and sign off. |
