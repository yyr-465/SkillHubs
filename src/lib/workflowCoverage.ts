import type {
  InventoryDiagnostic,
  InventoryInstallation,
  InventoryLocation,
  InventoryManifest,
  InventoryRoot,
} from "../../shared/inventory/manifest.ts";

export type WorkflowRequirement = {
  readonly id: string;
  readonly label: string;
  readonly outcome: string;
  readonly priority: "required" | "optional";
  readonly phrases: readonly string[];
};

export type WorkflowStep = {
  readonly id: string;
  readonly label: string;
  readonly outcome: string;
  readonly optional: boolean;
  readonly requirements: readonly WorkflowRequirement[];
};

export type WorkflowDefinition = {
  readonly id: string;
  readonly label: string;
  readonly goal: string;
  readonly steps: readonly WorkflowStep[];
};

export type WorkflowCoverageInput = {
  readonly manifest: InventoryManifest;
  readonly workflow: WorkflowDefinition;
  readonly includedOptionalStepIds: readonly string[];
};

const evidenceFields = ["name", "description", "compatibility"] as const;

export type WorkflowEvidence = {
  readonly field: typeof evidenceFields[number];
  readonly text: string;
  readonly matchedPhrases: readonly string[];
};

export type WorkflowCandidate = {
  readonly installationId: string;
  readonly evidence: readonly WorkflowEvidence[];
  readonly locations: readonly Readonly<InventoryLocation>[];
  readonly declaredCompatibility?: string;
  readonly sameFileInstallationIds: readonly string[];
};

export type WorkflowCoverageRequirement = {
  readonly requirementId: string;
  readonly candidates: readonly WorkflowCandidate[];
  readonly review: { readonly status: "pending" };
};

export type WorkflowCoverageStep = {
  readonly stepId: string;
  readonly included: boolean;
  readonly requirements: readonly WorkflowCoverageRequirement[];
};

export type WorkflowScanScope = {
  readonly checkedInstallations: number;
  readonly hasScanLimitations: boolean;
  readonly roots: readonly Readonly<InventoryRoot>[];
  readonly diagnostics: readonly Readonly<InventoryDiagnostic>[];
  readonly omittedDiagnostics: number;
};

export type WorkflowCoverageResult = {
  readonly workflowId: string;
  readonly inventoryGeneratedAt: string;
  readonly scope: WorkflowScanScope;
  readonly steps: readonly WorkflowCoverageStep[];
  readonly confirmedGaps: readonly [];
};

function normalizeMatchText(text: string): string {
  const words = text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu);
  // Padding preserves whole-token boundaries when comparing a phrase with a field.
  return words ? ` ${words.join(" ")} ` : "";
}

function prepareInstallation(installation: InventoryInstallation) {
  const fields = evidenceFields.flatMap((field) => {
    const text = installation[field];
    return text === undefined ? [] : [{ field, text, normalized: normalizeMatchText(text) }];
  });
  return { installation, fields };
}

function findCandidates(
  installations: readonly ReturnType<typeof prepareInstallation>[],
  phrases: readonly string[],
): WorkflowCandidate[] {
  const searchPhrases = phrases.map((text) => ({ text, normalized: normalizeMatchText(text) }));
  const idsByHash = new Map<string, string[]>();
  const matches = [];

  for (const { installation, fields } of installations) {
    const evidence: WorkflowEvidence[] = [];
    for (const { field, text, normalized } of fields) {
      const matchedPhrases = searchPhrases
        .filter((phrase) => phrase.normalized && normalized.includes(phrase.normalized))
        .map((phrase) => phrase.text);
      if (matchedPhrases.length > 0) evidence.push({ field, text, matchedPhrases });
    }
    if (evidence.length === 0) continue;

    const { id, skillMdSha256 } = installation;
    const sameFileIds = idsByHash.get(skillMdSha256) ?? [];
    sameFileIds.push(id);
    idsByHash.set(skillMdSha256, sameFileIds);
    matches.push({ installation, evidence, sameFileIds });
  }

  return matches.map(({ installation, evidence, sameFileIds }) => ({
    installationId: installation.id,
    evidence,
    locations: installation.locations,
    ...(installation.compatibility === undefined ? {} : { declaredCompatibility: installation.compatibility }),
    sameFileInstallationIds: sameFileIds.filter((id) => id !== installation.id),
  }));
}

/** Compare a validated inventory with a workflow without changing either input or assigning coverage. */
export function analyzeWorkflowCoverage({
  manifest,
  workflow,
  includedOptionalStepIds,
}: WorkflowCoverageInput): WorkflowCoverageResult {
  const installations = manifest.installations.map(prepareInstallation);
  const { roots, diagnostics, omittedDiagnostics } = manifest;

  return {
    workflowId: workflow.id,
    inventoryGeneratedAt: manifest.generatedAt,
    scope: {
      checkedInstallations: installations.length,
      hasScanLimitations: roots.some(({ status }) => status !== "scanned")
        || diagnostics.length > 0 || omittedDiagnostics > 0,
      roots,
      diagnostics,
      omittedDiagnostics,
    },
    steps: workflow.steps.map((step): WorkflowCoverageStep => {
      const included = !step.optional || includedOptionalStepIds.includes(step.id);
      return {
        stepId: step.id,
        included,
        requirements: included ? step.requirements.map((requirement) => ({
          requirementId: requirement.id,
          candidates: findCandidates(installations, requirement.phrases),
          review: { status: "pending" },
        })) : [],
      };
    }),
    confirmedGaps: [],
  };
}
