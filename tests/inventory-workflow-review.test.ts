import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateInventoryManifest } from "../shared/inventory/manifest.ts";
import { inventoryDeliveryWorkflow } from "../src/lib/inventoryWorkflow.ts";
import { analyzeWorkflowCoverage } from "../src/lib/workflowCoverage.ts";
import {
  applyWorkflowReview,
  clearWorkflowStepReviews,
  getConfirmedWorkflowGaps,
  getWorkflowReview,
  type WorkflowReviewAddress,
  type WorkflowReviewDecision,
  type WorkflowReviewDecisions,
} from "../src/lib/workflowReview.ts";

function readFixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../qa/m2/${name}.json`, import.meta.url), "utf8"));
}

function reviewContext(includedOptionalStepIds: readonly string[] = []) {
  const validated = validateInventoryManifest(readFixture("inventory-v1"));
  assert.ok(validated.ok, "the frozen inventory passes the production V1 validator");
  const { manifest } = validated;
  const analysis = analyzeWorkflowCoverage({ manifest, workflow: inventoryDeliveryWorkflow, includedOptionalStepIds });
  return { manifest, analysis };
}

const pending = { status: "pending" } as const;
const gap = { status: "confirmed_gap", goalRelevant: true, availabilityChecked: true } as const;
const manuallyCovered = { status: "confirmed_covered", basis: "manual" } as const;

test("replaying the frozen actions exactly reproduces the final reviews and gaps", () => {
  const context = reviewContext();
  const { reviewActions, result } = readFixture("analysis-example") as {
    reviewActions: (WorkflowReviewAddress & { review: WorkflowReviewDecision })[];
    result: {
      steps: { stepId: string; requirements: { requirementId: string; review: WorkflowReviewDecision }[] }[];
      confirmedGaps: WorkflowReviewAddress[];
    };
  };
  let decisions: WorkflowReviewDecisions = new Map();
  assert.deepEqual(getConfirmedWorkflowGaps(decisions, context.analysis), []);

  for (const { stepId, requirementId, review } of reviewActions) {
    const address = { stepId, requirementId };
    assert.deepEqual(getWorkflowReview(decisions, address), pending);
    decisions = applyWorkflowReview(decisions, context, address, review);
    assert.deepEqual(getWorkflowReview(decisions, address), review);
  }
  for (const { stepId, requirements } of result.steps) {
    for (const { requirementId, review } of requirements) {
      assert.deepEqual(getWorkflowReview(decisions, { stepId, requirementId }), review);
    }
  }
  assert.deepEqual(getConfirmedWorkflowGaps(decisions, context.analysis), result.confirmedGaps);
});

test("candidate coverage requires a current row candidate and stays specific to its step", () => {
  const context = reviewContext();
  const verify = { stepId: "verify", requirementId: "browser-e2e" };
  const release = { stepId: "release", requirementId: "browser-e2e" };
  const decisions: WorkflowReviewDecisions = new Map();
  const candidate = {
    status: "confirmed_covered", basis: "candidate", installationId: context.manifest.installations[4].id,
  } as const;
  const contractInstallationId = context.manifest.installations[0].id;

  assert.equal(applyWorkflowReview(decisions, context, verify, { ...candidate, installationId: contractInstallationId }), decisions);
  assert.equal(applyWorkflowReview(decisions, context, { ...verify, stepId: "unknown" }, candidate), decisions);
  assert.equal(applyWorkflowReview(decisions, context, { ...verify, requirementId: "unknown" }, candidate), decisions);
  const updated = applyWorkflowReview(decisions, context, verify, candidate);
  assert.deepEqual(getWorkflowReview(updated, verify), candidate);
  assert.deepEqual(getWorkflowReview(updated, release), pending);
  assert.deepEqual(getWorkflowReview(decisions, verify), pending);
});

test("manual coverage of a no-hit row accepts a known installation or no installation ID", () => {
  const context = reviewContext();
  const address = { stepId: "verify", requirementId: "user-acceptance" };
  const known = { ...manuallyCovered, installationId: context.manifest.installations[0].id };
  const decisions = applyWorkflowReview(new Map(), context, address, known);
  assert.deepEqual(getWorkflowReview(decisions, address), known);

  const unknown = { ...manuallyCovered, installationId: "f".repeat(64) };
  assert.equal(applyWorkflowReview(decisions, context, address, unknown), decisions);
  const noInstallation = applyWorkflowReview(decisions, context, address, manuallyCovered);
  assert.deepEqual(getWorkflowReview(noInstallation, address), manuallyCovered);
});

test("both attestations gate a gap, and revision or clearing removes the suggestion", () => {
  const context = reviewContext();
  const address = { stepId: "verify", requirementId: "fixture-design" };
  const decisions: WorkflowReviewDecisions = new Map();
  assert.equal(applyWorkflowReview(decisions, context, address, {
    ...gap,
    // @ts-expect-error A gap requires an affirmative availability check.
    availabilityChecked: false,
  }), decisions);
  assert.equal(applyWorkflowReview(decisions, context, address, {
    ...gap,
    // @ts-expect-error A gap requires affirmative goal relevance.
    goalRelevant: false,
  }), decisions);
  assert.deepEqual(getConfirmedWorkflowGaps(decisions, context.analysis), []);

  const confirmed = applyWorkflowReview(decisions, context, address, gap);
  assert.deepEqual(getConfirmedWorkflowGaps(confirmed, context.analysis), [address]);
  const revised = applyWorkflowReview(confirmed, context, address, manuallyCovered);
  assert.deepEqual(getWorkflowReview(revised, address), manuallyCovered);
  assert.deepEqual(getConfirmedWorkflowGaps(revised, context.analysis), []);
  const cleared = applyWorkflowReview(confirmed, context, address, pending);
  assert.deepEqual(getWorkflowReview(cleared, address), pending);
  assert.deepEqual(getConfirmedWorkflowGaps(cleared, context.analysis), []);
});

test("optional steps reset independently and optional gaps follow the workflow order", () => {
  const context = reviewContext(["legacy-picker"]);
  const skipped = reviewContext();
  const optionalStep = { stepId: "legacy-picker", requirementId: "native-picker-testing" };
  const optionalRequirement = { stepId: "verify", requirementId: "translation-regression" };
  const release = { stepId: "release", requirementId: "pages-release-verification" };
  const decisions: WorkflowReviewDecisions = new Map();
  assert.equal(applyWorkflowReview(decisions, skipped, optionalStep, gap), decisions);

  const reviewed = [optionalStep, release, optionalRequirement].reduce(
    (current, address) => applyWorkflowReview(current, context, address, gap), decisions,
  );
  assert.deepEqual(getConfirmedWorkflowGaps(reviewed, context.analysis), [optionalRequirement, release, optionalStep]);
  assert.deepEqual(getConfirmedWorkflowGaps(reviewed, skipped.analysis), [optionalRequirement, release]);

  const restarted = clearWorkflowStepReviews(reviewed, optionalStep.stepId);
  assert.deepEqual(getWorkflowReview(restarted, optionalStep), pending);
  assert.deepEqual(getWorkflowReview(restarted, release), gap);
  assert.deepEqual(getConfirmedWorkflowGaps(restarted, context.analysis), [optionalRequirement, release]);
});
