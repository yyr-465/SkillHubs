# M2 Synthetic Acceptance Expectations

The independent QA reviewer derived the rows below from the synthetic inputs and the specification. The lead independently prepared the example, compared both sets of results and signed off. The installation metadata, hashes, paths and decisions are fictional. [Inventory](inventory-v1.json) · [Workflow](workflow.json) · [Analysis example](analysis-example.json)

## Candidate hand-check

Installation numbers refer to the corresponding positions in `inventory-v1.json`. Their V1 IDs consist of that digit repeated 64 times. Each hit retains the entire raw field value, even when the match spans punctuation, a case change, or widened characters. Compare full output objects with the analysis example.

| Step and requirement | Expected candidates in order | Evidence to inspect | Simulated user's decision in example |
| --- | --- | --- | --- |
| `specify / requirements-specification` | 7 | `name` matches `requirements specification`. `description` matches `acceptance criteria`. | Covered by 7 after checking that it supports defining verifiable outcomes. |
| `contract / schema-validation` | 1, 2, 3 | `name` matches `schema validation` for all three. 1 and 2 are same-hash peers. 1 has two locators. 3 has a different digest and its description mentions spreadsheet checks and the plural `schema validations`. | Covered by 1 after checking its fit. The same-name entry 3 is unsuitable for V1. |
| `scan / filesystem-scanning` | 4 | `description` matches `read-only filesystem scanning`. The installation came from a partial root. | Covered by 4 after local verification. The scope warning remains. |
| `import-review / local-import` | 4 | `description` matches `local file import`. The declared compatibility is visible as context. | Covered by 4 after checking Web file import. |
| `import-review / evidence-navigation` | 4 | `description` matches `evidence navigation` on the second line. | Pending until evidence navigation is independently checked. |
| `verify / fixture-design` | None | The generic description of 6 yields zero hits. | Pending until the user checks further. |
| `verify / browser-e2e` | 5 | `description` matches `browser end-to-end testing`. Preserve the full-width `ＢＲＯＷＳＥＲ` in the field text. | Covered by 5 for the candidate build. |
| `verify / user-acceptance` | None | No field matches. | Covered manually. The simulated user verified an appropriate Skill outside this inventory, so the record has no installation ID. |
| `verify / translation-regression` | None | Optional ability with no hit. | Pending. Keep the row out of the required step tally and the gap list. |
| `release / pages-release-verification` | 5 | `compatibility` alone matches `pages release verification`. The phrase describes a prerequisite for Skill 5. | Confirmed gap after the user rejects 5 for this task, verifies the relevant sources and finds no suitable Skill, and affirms that release verification is needed. |
| `release / browser-e2e` | 5 | The same `description` match as in `verify`. | Pending. The candidate-build decision has no effect on the published-site review. |
| `legacy-picker / native-picker-testing` | No row by default | The step is skipped. Including it yields a row with no candidates. | No decision while skipped. Starts pending when included. |

Initial scope contains 7 installations, 8 locators, 2 sources (1 `scanned`, 1 `partial`), 1 `directory_unreadable` diagnostic, and 0 omitted diagnostics. Skill 6 has no hits. Every included row starts `pending` and the initial gap list is empty. After the example's manual decisions, the only suggestion is `release / pages-release-verification`. Opening it returns to that review row.

## Counterexamples

Apply each variant independently to fresh synthetic inputs. The matcher fixtures are acceptance cases for M2.1. Interaction cases describe expected M2.2 behavior.

| Variant | Expected result |
| --- | --- |
| Set 6's `name` to `Schema`, `description` to `Validation`, and its relative path to `synthetic-fixture-design/SKILL.md`. | No new candidate. Phrases stay within one field and locators are context. The plural `schema validations` on 3 continues to give zero description hits. |
| Set 6's `description` to `This does not provide <b>synthetic fixture design</b>.` | 6 is a candidate for `verify / fixture-design` from its description. It remains pending. Render the exact text literally, including angle brackets. The user can see the negation and reject the candidate. |
| Use an empty installation array, mark both roots `scanned`, clear diagnostics and keep the omitted count at zero. | V1 accepts the fixture. Report 0 checked installations, two scanned sources, no warning and no candidates. Included rows stay pending, with no suggestions. |
| Mark both roots `scanned` and keep the fixture's diagnostic. Separately, clear diagnostics and set `omittedDiagnostics` to 1. | Both variants pass V1 and retain candidate rows. A diagnostic alone or an omitted count alone sets `hasScanLimitations`. Preserve the original root statuses. |
| Set the second root to `missing`, `unreadable` or `skipped_link` in separate copies. Remove installation 4 and the second locator of installation 1 in each. | V1 accepts each copy. Six installations are checked, 4 disappears from scan, import, and evidence navigation, the source status remains visible, and all included rows start pending. Keeping a locator into any of those three statuses must fail V1. |
| Select 5 for `verify / browser-e2e`, then inspect `release / browser-e2e`. | The release requirement is still pending. Attempting candidate-based coverage with an ID absent from a row is invalid. Manual verification can cover a no-hit row with a valid known V1 ID or with no ID for a source outside the inventory. |
| Try saving a gap for `verify / fixture-design` after checking only relevance. Then attest to availability as well. Finally clear the decision. | Until both checks are affirmative, the row stays pending and creates no suggestion. With both checks the row enters confirmed gaps. Clearing removes that suggestion. Apply the same checks to an optional requirement before it can generate a suggestion. |
| Include `legacy-picker`, confirm a simulated gap for the now-relevant picker check, then skip and re-include it. | The included step can produce a confirmed gap. Skipping removes its decision and suggestion. Re-including restores the requirement in pending state. Other rows keep their decisions. |
| With an active review, choose invalid V1, cancel a file choice, then successfully choose the original valid fixture again. | Invalid and cancelled choices preserve the complete active review. A successful replacement starts fresh, even for the same file. Clear or page exit invalidates an in-flight read. Refresh and back/forward cache restoration start with no review. |

## QA reconciliation and sign-off

- Candidate IDs, order, evidence fields, phrase matches, and scan counts matched the lead's independent hand-walk. In particular, the same-name spreadsheet entry and the compatibility prerequisite both remain candidates whose suitability needs human review.
- QA found that V1 can accept a `scanned` status alongside a diagnostic. The lead added a scan warning for any diagnostics or omitted diagnostic details independently of root status. The status still comes from V1.
- QA identified the need to return from the M1 installation view to the original review row, reset on imports of the same file, and preserve independent decisions when a capability recurs. These interactions are specified and included in the counterexamples.
- The fixture passed the released V1 validator and M1 `readInventory` boundary. QA also ran the original and 11 V1 variants, including invalid IDs, paths, or source relationships and unsupported version. The lead and QA each ran the existing contract and Web checks with 11 passing tests. This sign-off covers the M2.0 design and synthetic data. M2.1 runs the future matcher against these expectations and M2.2 exercises the recorded user actions in the browser.
