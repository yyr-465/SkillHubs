import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "@/i18n";
import type { WorkflowCandidate, WorkflowRequirement } from "@/lib/workflowCoverage";
import type { WorkflowReviewAddress, WorkflowReviewDecision } from "@/lib/workflowReview";
import type { InventoryInstallation } from "../../../shared/inventory/manifest.ts";
import { InventoryLocations, type SourceLabel } from "./InventoryLocations";
import { destinationFocus, field, focus, muted, secondary, wrap } from "./styles";

type InstallationLookup = ReadonlyMap<string, InventoryInstallation>;

export function WorkflowRequirementReview({ id, address, requirement, candidates, decision, installationsById, sourceLabel, onDecision, onViewInstallation, onBrowseInstallations }: {
  id: string;
  address: WorkflowReviewAddress;
  requirement: WorkflowRequirement;
  candidates: readonly WorkflowCandidate[];
  decision: WorkflowReviewDecision;
  installationsById: InstallationLookup;
  sourceLabel: SourceLabel;
  onDecision: (decision: WorkflowReviewDecision) => void;
  onViewInstallation: (id: string) => void;
  onBrowseInstallations: () => void;
}) {
  const { t } = useTranslation();
  const covered = decision.status === "confirmed_covered" ? decision : undefined;
  const installation = covered?.installationId ? installationsById.get(covered.installationId) : undefined;

  return (
    <article id={id} tabIndex={-1} aria-labelledby={id + "-heading"}
      data-workflow-requirement={requirement.id} data-workflow-status={decision.status}
      data-workflow-basis={covered?.basis} data-workflow-installation={covered?.installationId}
      className={"min-w-0 scroll-m-4 space-y-2 rounded-md border border-border bg-card p-2 @sm:p-3 " + destinationFocus}>
      <h4 id={id + "-heading"} className={"text-sm font-semibold " + wrap}>
        {t(`inventory.workflow.requirement.${requirement.id}`, requirement.label)}
        {requirement.priority === "optional" && <span className="font-normal text-muted-foreground">{" · " + t("inventory.workflow.optionalRequirement")}</span>}
      </h4>
      <p className={muted}>{t(`inventory.workflow.outcome.${address.stepId}.${requirement.id}`, requirement.outcome)}</p>
      <p className={"text-sm font-medium " + wrap} aria-live="polite">
        {t(`inventory.workflow.status.${decision.status}`)}
        {covered?.basis === "manual" && <span className="font-normal text-muted-foreground">{" · " + t("inventory.workflow.manualBasis")}</span>}
        {installation && <> · <bdi>{installation.name}</bdi></>}
      </p>
      <p className={muted}>{candidates.length
        ? t("inventory.workflow.candidateCount").replace("{count}", String(candidates.length))
        : t("inventory.workflow.noCandidates")}</p>
      {candidates.length > 0 && (
        <ul className="space-y-2">
          {candidates.map((candidate) => (
            <li key={candidate.installationId}>
              <CandidateReview candidate={candidate} installationsById={installationsById} sourceLabel={sourceLabel}
                onView={() => onViewInstallation(candidate.installationId)}
                onCover={() => onDecision({ status: "confirmed_covered", basis: "candidate", installationId: candidate.installationId })} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" data-workflow-action="browse-installations" className={secondary + " " + wrap} onClick={onBrowseInstallations}>
          {t("inventory.workflow.browseInstallations")}
        </button>
        {decision.status !== "pending" && (
          <button type="button" data-workflow-action="clear-decision" className={secondary + " " + wrap} onClick={() => onDecision({ status: "pending" })}>
            {t("inventory.workflow.clearDecision")}
          </button>
        )}
      </div>
      <ReviewDisclosure action="open-manual" title={t("inventory.workflow.openManual")}>
        <ManualReviewForm installationsById={installationsById} sourceLabel={sourceLabel}
          installationId={covered?.basis === "manual" ? covered.installationId : undefined} onDecision={onDecision} />
      </ReviewDisclosure>
      <ReviewDisclosure action="open-gap" title={t("inventory.workflow.openGap")}>
        <GapReviewForm onDecision={onDecision} />
      </ReviewDisclosure>
    </article>
  );
}

function ReviewDisclosure({ action, title, children }: { action: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="rounded-md border border-border bg-background p-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary data-workflow-action={action} className={"cursor-pointer rounded text-sm font-medium " + focus}>{title}</summary>
      {open && children}
    </details>
  );
}

function closeForm(form: HTMLFormElement) {
  const disclosure = form.closest("details");
  if (disclosure) disclosure.open = false;
}

function ManualReviewForm({ installationsById, sourceLabel, installationId, onDecision }: {
  installationsById: InstallationLookup;
  sourceLabel: SourceLabel;
  installationId?: string;
  onDecision: (decision: WorkflowReviewDecision) => void;
}) {
  const { t } = useTranslation();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const id = new FormData(form).get("installation");
    closeForm(form);
    onDecision({ status: "confirmed_covered", basis: "manual", ...(typeof id === "string" && id ? { installationId: id } : {}) });
  }

  return (
    <form className="mt-2 space-y-2" onSubmit={submit}>
      <label className="grid min-w-0 gap-1 text-sm">
        {t("inventory.workflow.manualInstallation")}
        <select name="installation" data-workflow-action="manual-installation" defaultValue={installationId ?? ""} className={field}>
          <option value="">{t("inventory.workflow.manualOutsideInventory")}</option>
          {[...installationsById.values()].map(({ id, name, locations: [location] }) => (
            <option key={id} value={id}>{name} · {sourceLabel(location.rootId)} · {location.relativePath}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={secondary + " " + wrap} data-workflow-action="confirm-manual">{t("inventory.workflow.confirmManual")}</button>
    </form>
  );
}

function GapReviewForm({ onDecision }: { onDecision: (decision: WorkflowReviewDecision) => void }) {
  const { t } = useTranslation();
  const [goalRelevant, setGoalRelevant] = useState(false);
  const [availabilityChecked, setAvailabilityChecked] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!goalRelevant || !availabilityChecked) return;
    closeForm(event.currentTarget);
    onDecision({ status: "confirmed_gap", goalRelevant: true, availabilityChecked: true });
  }

  return (
    <form className="mt-2 space-y-2" onSubmit={submit}>
      <label className="flex min-w-0 items-start gap-2 text-sm">
        <input type="checkbox" data-workflow-action="goal-relevant" checked={goalRelevant}
          className={"mt-0.5 shrink-0 " + focus} onChange={(event) => setGoalRelevant(event.currentTarget.checked)} />
        {t("inventory.workflow.goalRelevant")}
      </label>
      <label className="flex min-w-0 items-start gap-2 text-sm">
        <input type="checkbox" data-workflow-action="availability-checked" checked={availabilityChecked}
          className={"mt-0.5 shrink-0 " + focus} onChange={(event) => setAvailabilityChecked(event.currentTarget.checked)} />
        {t("inventory.workflow.availabilityChecked")}
      </label>
      <button type="submit" className={secondary + " " + wrap} data-workflow-action="confirm-gap" disabled={!goalRelevant || !availabilityChecked}>
        {t("inventory.workflow.confirmGap")}
      </button>
    </form>
  );
}

function CandidateReview({ candidate, installationsById, sourceLabel, onView, onCover }: {
  candidate: WorkflowCandidate;
  installationsById: InstallationLookup;
  sourceLabel: SourceLabel;
  onView: () => void;
  onCover: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const installation = installationsById.get(candidate.installationId);
  const [firstLocation] = candidate.locations;
  const compatibilityHit = candidate.evidence.some(({ field }) => field === "compatibility");

  return (
    <details data-workflow-candidate={candidate.installationId} className="min-w-0 rounded-md border border-border bg-background p-2"
      onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={"cursor-pointer rounded text-sm font-medium " + focus + " " + wrap}>
        <bdi>{installation?.name ?? candidate.installationId}</bdi>
        <span className="block text-xs font-normal text-muted-foreground">
          {sourceLabel(firstLocation.rootId)} · <code dir="ltr"><bdi>{firstLocation.relativePath}</bdi></code>
        </span>
      </summary>
      {open && (
        <div className="mt-2 space-y-2 border-t border-border pt-2">
          {compatibilityHit && candidate.evidence.length === 1 && (
            <p className="text-sm font-semibold" data-workflow-compatibility-only>{t("inventory.workflow.compatibilityOnly")}</p>
          )}
          <dl className="space-y-2">
            {candidate.evidence.map(({ field, text, matchedPhrases }) => (
              <div key={field} data-workflow-evidence={field} className="space-y-1">
                <dt className="text-sm font-medium">{t(`inventory.workflow.field.${field}`)}</dt>
                <dd data-workflow-raw className={"whitespace-pre-wrap text-sm " + wrap}><bdi>{text}</bdi></dd>
                <dd className={muted + " " + wrap}>
                  {t("inventory.workflow.matchedPhrases")} {matchedPhrases.map((phrase, index) => (
                    <span key={index}>{index > 0 && " · "}<code data-workflow-phrase dir="ltr"><bdi>{phrase}</bdi></code></span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          {!compatibilityHit && (
            <p className={"whitespace-pre-wrap text-sm " + wrap}>
              {candidate.declaredCompatibility === undefined ? t("inventory.workflow.compatibilityUnknown") : (
                <><span className="font-medium">{t("inventory.compatibility")}</span> <bdi>{candidate.declaredCompatibility}</bdi></>
              )}
            </p>
          )}
          {candidate.declaredCompatibility !== undefined && <p className={muted}>{t("inventory.workflow.compatibilityReview")}</p>}
          <div data-workflow-locators>
            <InventoryLocations locations={candidate.locations} sourceLabel={sourceLabel} />
          </div>
          {candidate.sameFileInstallationIds.length > 0 && (
            <div data-workflow-peers className="space-y-1 rounded-md border border-border p-2">
              <p className="text-sm font-medium">{t("inventory.workflow.sameHash")}</p>
              <p className={muted}>{t("inventory.workflow.sameHashReview")}</p>
              {candidate.sameFileInstallationIds.map((id) => {
                const peer = installationsById.get(id);
                return peer && (
                  <div key={id} className="border-t border-border pt-1">
                    <p className={"text-sm " + wrap}><bdi>{peer.name}</bdi></p>
                    <InventoryLocations locations={peer.locations} sourceLabel={sourceLabel} />
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" data-workflow-action="view-installation" className={secondary + " " + wrap} onClick={onView}>
              {t("inventory.viewInstallation")}
            </button>
            <button type="button" data-workflow-action="confirm-candidate" className={secondary + " " + wrap} onClick={onCover}>
              {t("inventory.workflow.confirmCandidate")}
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
