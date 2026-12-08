import { useMemo, useState } from "react";
import { ListChecks } from "lucide-react";
import { useTranslation } from "@/i18n";
import { inventoryDeliveryWorkflow as workflow } from "@/lib/inventoryWorkflow";
import { analyzeWorkflowCoverage, type WorkflowCoverageStep, type WorkflowScanScope, type WorkflowStep } from "@/lib/workflowCoverage";
import {
  applyWorkflowReview,
  clearWorkflowStepReviews,
  getConfirmedWorkflowGaps,
  getWorkflowReview,
  type WorkflowReviewAddress,
  type WorkflowReviewDecision,
  type WorkflowReviewDecisions,
} from "@/lib/workflowReview";
import type { InventoryInstallation, InventoryManifest } from "../../../shared/inventory/manifest.ts";
import type { SourceLabel } from "./InventoryLocations";
import { WorkflowRequirementReview } from "./WorkflowRequirementReview";
import { field, focus, muted, secondary, surface, wrap } from "./styles";

type WorkflowReviewProps = {
  manifest: InventoryManifest;
  sourceLabel: SourceLabel;
  onViewInstallation: (id: string, returnToRow: () => void) => void;
  onBrowseInstallations: (returnToRow: () => void) => void;
  onViewCoverage: () => void;
};

function reviewRowId({ stepId, requirementId }: WorkflowReviewAddress) {
  return `workflow-review-${stepId}/${requirementId}`;
}

function focusReviewRow(address: WorkflowReviewAddress) {
  const step = document.getElementById("workflow-step-" + address.stepId);
  if (step instanceof HTMLDetailsElement) step.open = true;
  const destination = document.getElementById(reviewRowId(address)) ?? step?.querySelector("summary");
  destination?.focus({ preventScroll: true });
  destination?.scrollIntoView({ block: "start" });
}

export function WorkflowReview({ onReset, ...props }: WorkflowReviewProps & { onReset: () => void }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(false);

  return (
    <section data-workflow-review className={surface + " space-y-3"} aria-labelledby="workflow-review-heading">
      <h2 id="workflow-review-heading" className="flex items-center gap-2 text-lg font-semibold">
        <ListChecks aria-hidden="true" className="size-4 shrink-0" />
        {t("inventory.workflow.title")}
      </h2>
      <label className="grid min-w-0 gap-1 text-sm">
        {t("inventory.workflow.choose")}
        <select data-workflow-select className={field} value={selected ? workflow.id : ""} onChange={(event) => {
          setSelected(event.currentTarget.value === workflow.id);
          onReset();
        }}>
          <option value="">{t("inventory.workflow.placeholder")}</option>
          <option value={workflow.id}>{t("inventory.workflow.builtin.option")}</option>
        </select>
      </label>
      {selected && <ActiveWorkflowReview {...props} />}
    </section>
  );
}

function ActiveWorkflowReview({ manifest, sourceLabel, onViewInstallation, onBrowseInstallations, onViewCoverage }: WorkflowReviewProps) {
  const { t } = useTranslation();
  const [includedOptionalStepIds, setIncludedOptionalStepIds] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<WorkflowReviewDecisions>(() => new Map());
  const analysis = useMemo(() => analyzeWorkflowCoverage({ manifest, workflow, includedOptionalStepIds }), [manifest, includedOptionalStepIds]);
  const installationsById = useMemo(() => new Map(manifest.installations.map((installation) => [installation.id, installation])), [manifest]);
  const gaps = getConfirmedWorkflowGaps(decisions, analysis);

  function setStepIncluded(stepId: string, included: boolean) {
    setIncludedOptionalStepIds((current) => included ? [...current, stepId] : current.filter((id) => id !== stepId));
    if (!included) setDecisions((current) => clearWorkflowStepReviews(current, stepId));
  }

  function saveReview(address: WorkflowReviewAddress, decision: WorkflowReviewDecision) {
    setDecisions((current) => applyWorkflowReview(current, { analysis, manifest }, address, decision));
    focusReviewRow(address);
  }

  return (
    <>
      <div className="space-y-1">
        <h3 className={"font-semibold " + wrap}>{t("inventory.workflow.builtin.name", workflow.label)}</h3>
        <p className={muted}>{t("inventory.workflow.builtin.goal", workflow.goal)}</p>
      </div>
      <ScopeSummary scope={analysis.scope} onViewCoverage={onViewCoverage} />
      <div className="space-y-2">
        {workflow.steps.map((step, index) => (
          <StepReview
            key={step.id}
            step={step}
            result={analysis.steps[index]}
            decisions={decisions}
            installationsById={installationsById}
            sourceLabel={sourceLabel}
            onInclude={(included) => setStepIncluded(step.id, included)}
            onDecision={saveReview}
            onViewInstallation={onViewInstallation}
            onBrowseInstallations={onBrowseInstallations}
          />
        ))}
      </div>
      <section className="space-y-2 border-t border-border pt-3" aria-labelledby="workflow-gaps-heading">
        <h3 id="workflow-gaps-heading" className="font-semibold">{t("inventory.workflow.gaps")}</h3>
        {gaps.length === 0 ? <p className={muted}>{t("inventory.workflow.noGaps")}</p> : (
          <ul className="space-y-2">
            {gaps.map((gap) => {
              const step = workflow.steps.find(({ id }) => id === gap.stepId);
              const requirement = step?.requirements.find(({ id }) => id === gap.requirementId);
              if (!step || !requirement) return null;
              return (
                <li key={reviewRowId(gap)} data-workflow-gap={`${gap.stepId}/${gap.requirementId}`} className={surface + " space-y-1"}>
                  <p className={muted}>{t(`inventory.workflow.step.${step.id}.label`, step.label)}</p>
                  <p className="font-medium">{t(`inventory.workflow.requirement.${requirement.id}`, requirement.label)}</p>
                  <p className={muted}>{t(`inventory.workflow.outcome.${step.id}.${requirement.id}`, requirement.outcome)}</p>
                  <button type="button" className={secondary + " " + wrap} data-workflow-action="go-to-gap" onClick={() => focusReviewRow(gap)}>
                    {t("inventory.workflow.returnReview")}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function ScopeSummary({ scope, onViewCoverage }: { scope: WorkflowScanScope; onViewCoverage: () => void }) {
  const { t } = useTranslation();
  const sourcesByStatus = new Map<string, number>();
  for (const { status } of scope.roots) sourcesByStatus.set(status, (sourcesByStatus.get(status) ?? 0) + 1);

  return (
    <div data-workflow-scope={scope.hasScanLimitations ? "limited" : "scanned"} className="space-y-2 rounded-md border border-border bg-muted/50 p-3 text-sm">
      <p className="font-medium">{t("inventory.workflow.scope.checked")
        .replace("{installations}", String(scope.checkedInstallations)).replace("{sources}", String(scope.roots.length))}</p>
      {scope.hasScanLimitations && <p>{t("inventory.workflow.scope.limited")}</p>}
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
        {[...sourcesByStatus].map(([status, count]) => <li key={status}>{t("inventory.status." + status)} · {count}</li>)}
        <li>{t("inventory.diagnostics").replace("{count}", String(scope.diagnostics.length))}</li>
        <li>{t("inventory.workflow.scope.omitted").replace("{count}", String(scope.omittedDiagnostics))}</li>
      </ul>
      <button type="button" className={secondary + " " + wrap} data-workflow-action="view-coverage" onClick={onViewCoverage}>
        {t("inventory.workflow.scope.view")}
      </button>
    </div>
  );
}

function StepReview({ step, result, decisions, installationsById, sourceLabel, onInclude, onDecision, onViewInstallation, onBrowseInstallations }: {
  step: WorkflowStep;
  result: WorkflowCoverageStep;
  decisions: WorkflowReviewDecisions;
  installationsById: ReadonlyMap<string, InventoryInstallation>;
  sourceLabel: SourceLabel;
  onInclude: (included: boolean) => void;
  onDecision: (address: WorkflowReviewAddress, decision: WorkflowReviewDecision) => void;
  onViewInstallation: WorkflowReviewProps["onViewInstallation"];
  onBrowseInstallations: WorkflowReviewProps["onBrowseInstallations"];
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const counts = { confirmed_covered: 0, confirmed_gap: 0, pending: 0 };
  for (const requirement of step.requirements) {
    if (requirement.priority === "required") {
      counts[getWorkflowReview(decisions, { stepId: step.id, requirementId: requirement.id }).status]++;
    }
  }

  return (
    <details id={"workflow-step-" + step.id} data-workflow-step={step.id} className="min-w-0 rounded-md border border-border bg-background p-2 @sm:p-3"
      onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className={"scroll-m-4 cursor-pointer rounded text-sm " + wrap + " " + focus}>
        <span className="font-semibold">{t(`inventory.workflow.step.${step.id}.label`, step.label)}</span>
        {step.optional && <span className="text-muted-foreground">{" · " + t("inventory.workflow.optionalStep")}</span>}
        <span className="block text-xs text-muted-foreground" data-workflow-progress>
          {result.included ? t("inventory.workflow.progress")
            .replace("{covered}", String(counts.confirmed_covered))
            .replace("{gap}", String(counts.confirmed_gap))
            .replace("{pending}", String(counts.pending)) : t("inventory.workflow.skipped")}
        </span>
      </summary>
      <div className="mt-2 space-y-3">
        <p className={muted}>{t(`inventory.workflow.step.${step.id}.outcome`, step.outcome)}</p>
        {step.optional && (
          <label className="flex min-w-0 items-start gap-2 text-sm">
            <input type="checkbox" data-workflow-action="include-step" className={"mt-0.5 shrink-0 " + focus} checked={result.included}
              onChange={(event) => onInclude(event.currentTarget.checked)} />
            {t("inventory.workflow.includeStep")}
          </label>
        )}
        {opened && result.included && result.requirements.map((row, index) => {
          const requirement = step.requirements[index];
          const address = { stepId: step.id, requirementId: row.requirementId };
          const returnToRow = () => focusReviewRow(address);
          return (
            <WorkflowRequirementReview
              key={row.requirementId}
              id={reviewRowId(address)}
              address={address}
              requirement={requirement}
              candidates={row.candidates}
              decision={getWorkflowReview(decisions, address)}
              installationsById={installationsById}
              sourceLabel={sourceLabel}
              onDecision={(decision) => onDecision(address, decision)}
              onViewInstallation={(id) => onViewInstallation(id, returnToRow)}
              onBrowseInstallations={() => onBrowseInstallations(returnToRow)}
            />
          );
        })}
      </div>
    </details>
  );
}
