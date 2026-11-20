import type { InventoryManifest } from "../../shared/inventory/manifest.ts";
import type { WorkflowCoverageResult } from "./workflowCoverage.ts";

export type WorkflowReviewAddress = {
  readonly stepId: string;
  readonly requirementId: string;
};

export type WorkflowReviewDecision =
  | { readonly status: "pending" }
  | { readonly status: "confirmed_covered"; readonly basis: "candidate"; readonly installationId: string }
  | { readonly status: "confirmed_covered"; readonly basis: "manual"; readonly installationId?: string }
  | { readonly status: "confirmed_gap"; readonly goalRelevant: true; readonly availabilityChecked: true };

export type WorkflowReviewDecisions = ReadonlyMap<string, ReadonlyMap<string, WorkflowReviewDecision>>;

const pendingReview = { status: "pending" } as const;

export function getWorkflowReview(
  decisions: WorkflowReviewDecisions,
  { stepId, requirementId }: WorkflowReviewAddress,
): WorkflowReviewDecision {
  return decisions.get(stepId)?.get(requirementId) ?? pendingReview;
}

export function applyWorkflowReview(
  decisions: WorkflowReviewDecisions,
  { analysis, manifest }: { analysis: WorkflowCoverageResult; manifest: InventoryManifest },
  { stepId, requirementId }: WorkflowReviewAddress,
  decision: WorkflowReviewDecision,
): WorkflowReviewDecisions {
  const step = analysis.steps.find((step) => step.stepId === stepId);
  const row = step?.included && step.requirements.find((row) => row.requirementId === requirementId);
  if (!row) return decisions;

  if (decision.status === "confirmed_covered") {
    const { installationId } = decision;
    if (decision.basis === "candidate") {
      if (!row.candidates.some((candidate) => candidate.installationId === installationId)) return decisions;
    } else if (installationId !== undefined && !manifest.installations.some(({ id }) => id === installationId)) {
      return decisions;
    }
  }
  if (decision.status === "confirmed_gap" && (decision.goalRelevant !== true || decision.availabilityChecked !== true)) {
    return decisions;
  }

  const previousStep = decisions.get(stepId);
  if (decision.status === "pending" && !previousStep?.has(requirementId)) return decisions;

  const nextStep = new Map(previousStep);
  if (decision.status === "pending") nextStep.delete(requirementId);
  else nextStep.set(requirementId, { ...decision });

  const next = new Map(decisions);
  if (nextStep.size) next.set(stepId, nextStep);
  else next.delete(stepId);
  return next;
}

export function clearWorkflowStepReviews(decisions: WorkflowReviewDecisions, stepId: string): WorkflowReviewDecisions {
  if (!decisions.has(stepId)) return decisions;
  const next = new Map(decisions);
  next.delete(stepId);
  return next;
}

export function getConfirmedWorkflowGaps(
  decisions: WorkflowReviewDecisions,
  analysis: WorkflowCoverageResult,
): WorkflowReviewAddress[] {
  const gaps: WorkflowReviewAddress[] = [];
  for (const step of analysis.steps) {
    if (!step.included) continue;
    const stepReviews = decisions.get(step.stepId);
    if (!stepReviews) continue;
    for (const { requirementId } of step.requirements) {
      if (stepReviews.get(requirementId)?.status === "confirmed_gap") {
        gaps.push({ stepId: step.stepId, requirementId });
      }
    }
  }
  return gaps;
}
