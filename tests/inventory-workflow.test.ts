import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateInventoryManifest, type InventoryManifest } from "../shared/inventory/manifest.ts";
import { inventoryDeliveryWorkflow } from "../src/lib/inventoryWorkflow.ts";
import { analyzeWorkflowCoverage, type WorkflowCoverageResult, type WorkflowDefinition } from "../src/lib/workflowCoverage.ts";

function readFixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../qa/m2/${name}.json`, import.meta.url), "utf8"));
}

function inventoryFixture(): InventoryManifest {
  const validated = validateInventoryManifest(readFixture("inventory-v1"));
  assert.ok(validated.ok, "the frozen inventory passes the production V1 validator");
  return validated.manifest;
}

function analyzeVariant(manifest: InventoryManifest, includedOptionalStepIds: readonly string[] = []) {
  const validated = validateInventoryManifest(manifest);
  assert.ok(validated.ok, "the in-memory variant must remain valid V1");
  return analyzeWorkflowCoverage({ manifest: validated.manifest, workflow: inventoryDeliveryWorkflow, includedOptionalStepIds });
}

function requirement(result: WorkflowCoverageResult, stepId: string, requirementId: string) {
  const row = result.steps.find((step) => step.stepId === stepId)?.requirements.find((row) => row.requirementId === requirementId);
  assert.ok(row, `expected requirement ${stepId}/${requirementId}`);
  return row;
}

test("initial workflow coverage equals the frozen result", () => {
  const manifest = inventoryFixture();
  const workflow = readFixture("workflow") as WorkflowDefinition;
  const { result: expected } = readFixture("analysis-example") as {
    result: { steps: { requirements: { review: unknown }[] }[]; confirmedGaps: unknown[] };
  };
  for (const step of expected.steps) {
    for (const requirement of step.requirements) requirement.review = { status: "pending" };
  }
  expected.confirmedGaps = [];

  const input = { manifest, workflow, includedOptionalStepIds: [] };
  const originalInput = structuredClone(input);
  assert.deepEqual(analyzeWorkflowCoverage(input), expected);
  assert.deepEqual(analyzeWorkflowCoverage(input), expected, "the same input returns the same result");
  assert.deepEqual(input, originalInput);
});

test("the built-in workflow matches the frozen definition and keeps stable IDs and usable phrases", () => {
  assert.deepEqual(inventoryDeliveryWorkflow, readFixture("workflow"));
  const { steps } = inventoryDeliveryWorkflow;
  assert.equal(new Set(steps.map((step) => step.id)).size, steps.length);
  for (const { id, requirements } of steps) {
    assert.equal(new Set(requirements.map((row) => row.id)).size, requirements.length, id);
    for (const { phrases } of requirements) {
      assert.ok(phrases.length > 0);
      for (const phrase of phrases) assert.match(phrase.normalize("NFKC").toLowerCase(), /[\p{L}\p{M}\p{N}]/u);
    }
  }
});

test("phrases stay within fields and hash peers stay within matching rows in inventory order", () => {
  const manifest = inventoryFixture();
  const [first, second, third, toolkit, , nonmatching] = manifest.installations;
  toolkit.description += "\nSchema validation.";
  toolkit.skillMdSha256 = first.skillMdSha256;
  nonmatching.name = "Schema";
  nonmatching.description = "Validation";
  nonmatching.skillMdSha256 = first.skillMdSha256;
  nonmatching.locations[0].relativePath = "synthetic-fixture-design/SKILL.md";
  manifest.installations.splice(0, 4, toolkit, second, first, third);

  const result = analyzeVariant(manifest);
  const { candidates } = requirement(result, "contract", "schema-validation");
  assert.deepEqual(candidates.map((item) => item.installationId), [toolkit.id, second.id, first.id, third.id]);
  assert.deepEqual(candidates.map((item) => item.sameFileInstallationIds), [
    [second.id, first.id], [toolkit.id, first.id], [toolkit.id, second.id], [],
  ]);
  assert.deepEqual(candidates[2].locations, first.locations);
  assert.deepEqual(candidates[3].evidence, [{ field: "name", text: third.name, matchedPhrases: ["schema validation"] }]);
  assert.deepEqual(requirement(result, "scan", "filesystem-scanning").candidates[0].sameFileInstallationIds, []);
  assert.deepEqual(requirement(result, "verify", "fixture-design").candidates, []);
});

test("evidence keeps original text and phrase order while respecting Unicode token boundaries", () => {
  const manifest = inventoryFixture();
  const planner = manifest.installations[6];
  planner.name = "Acceptance criteria, then ＲＥＱＵＩＲＥＭＥＮＴＳ specification.";
  planner.description = "αrequirements specification, acceptance criteria٧ and acceptance criteri\u0338a.";
  planner.compatibility = "Prerequisite: acceptance criteria.";
  const result = analyzeVariant(manifest);

  assert.deepEqual(requirement(result, "specify", "requirements-specification").candidates, [{
    installationId: planner.id,
    evidence: [
      { field: "name", text: planner.name, matchedPhrases: ["requirements specification", "acceptance criteria"] },
      { field: "compatibility", text: planner.compatibility, matchedPhrases: ["acceptance criteria"] },
    ],
    declaredCompatibility: planner.compatibility,
    locations: planner.locations,
    sameFileInstallationIds: [],
  }]);
});

test("compatibility alone and a negated description yield evidence that still needs review", () => {
  const manifest = inventoryFixture();
  const releaseCheck = manifest.installations[4];
  const generalist = manifest.installations[5];
  generalist.description = "This does not provide <b>synthetic fixture design</b>.";
  const result = analyzeVariant(manifest);

  const releaseRow = requirement(result, "release", "pages-release-verification");
  assert.deepEqual(releaseRow.candidates, [{
    installationId: releaseCheck.id,
    evidence: [{ field: "compatibility", text: releaseCheck.compatibility, matchedPhrases: ["pages release verification"] }],
    declaredCompatibility: releaseCheck.compatibility,
    locations: releaseCheck.locations,
    sameFileInstallationIds: [],
  }]);
  assert.deepEqual(releaseRow.review, { status: "pending" });

  const fixtureRow = requirement(result, "verify", "fixture-design");
  assert.deepEqual(fixtureRow.candidates, [{
    installationId: generalist.id,
    evidence: [{ field: "description", text: generalist.description, matchedPhrases: ["synthetic fixture design"] }],
    locations: generalist.locations,
    sameFileInstallationIds: [],
  }]);
  assert.deepEqual(fixtureRow.review, { status: "pending" });
  assert.deepEqual(result.confirmedGaps, []);
});

test("selecting an optional step opens its pending requirements in place", () => {
  const manifest = inventoryFixture();
  const skipped = analyzeVariant(manifest);
  const included = analyzeVariant(manifest, ["legacy-picker"]);
  assert.deepEqual(skipped.steps.at(-1), { stepId: "legacy-picker", included: false, requirements: [] });
  assert.deepEqual(included.steps.at(-1), {
    stepId: "legacy-picker",
    included: true,
    requirements: [
      { requirementId: "native-picker-testing", candidates: [], review: { status: "pending" } },
      { requirementId: "folder-import-retry", candidates: [], review: { status: "pending" } },
    ],
  });
  assert.deepEqual(included.steps.slice(0, -1), skipped.steps.slice(0, -1));

  const picker = manifest.installations[5];
  picker.description = "Run native directory picker testing on Windows.";
  assert.deepEqual(analyzeVariant(manifest).steps.at(-1), skipped.steps.at(-1));
  const pickerRow = requirement(analyzeVariant(manifest, ["legacy-picker"]), "legacy-picker", "native-picker-testing");
  assert.deepEqual(pickerRow.candidates, [{
    installationId: picker.id,
    evidence: [{ field: "description", text: picker.description, matchedPhrases: ["native directory picker testing"] }],
    locations: picker.locations,
    sameFileInstallationIds: [],
  }]);
  assert.deepEqual(pickerRow.review, { status: "pending" });
});

test("the real-trial browser aliases surface locatable leads without confirming coverage", () => {
  const manifest = inventoryFixture();
  const [devtools, automation, unrelated] = manifest.installations;
  devtools.description = "Inspect a web page with DevTools.";
  automation.description = "Browser automation with retries.";
  unrelated.description = "Integrate mydevtools and automate a terminal.";
  const result = analyzeVariant(manifest);
  for (const step of ["verify", "release"]) {
    const row = requirement(result, step, "browser-e2e");
    const leads = row.candidates.filter(({ installationId }) => installationId !== manifest.installations[4].id);
    assert.deepEqual(leads.map(({ installationId, evidence, locations }) => ({
      installationId, phrases: evidence.flatMap(({ matchedPhrases }) => matchedPhrases), locations,
    })), [
      { installationId: devtools.id, phrases: ["devtools"], locations: devtools.locations },
      { installationId: automation.id, phrases: ["browser automation"], locations: automation.locations },
    ]);
    assert.equal(row.review.status, "pending");
  }
  assert.deepEqual(result.confirmedGaps, []);
});

test("an empty inventory leaves all included requirements pending without gaps", () => {
  const manifest = inventoryFixture();
  manifest.installations = [];
  for (const root of manifest.roots) root.status = "scanned";
  manifest.diagnostics = [];
  const result = analyzeVariant(manifest);
  assert.deepEqual(result.scope, {
    checkedInstallations: 0,
    hasScanLimitations: false,
    roots: manifest.roots,
    diagnostics: [],
    omittedDiagnostics: 0,
  });
  const rows = result.steps.flatMap((step) => step.requirements);
  assert.equal(rows.length, 11);
  for (const row of rows) {
    assert.deepEqual(row.candidates, []);
    assert.deepEqual(row.review, { status: "pending" });
  }
  assert.deepEqual(result.confirmedGaps, []);
});

test("a partial root by itself limits the scan and still contributes candidates", () => {
  const manifest = inventoryFixture();
  manifest.diagnostics = [];
  const result = analyzeVariant(manifest);
  assert.equal(result.scope.hasScanLimitations, true);
  assert.deepEqual(result.scope.roots, manifest.roots);
  assert.equal(result.scope.checkedInstallations, 7);
  const { candidates } = requirement(result, "scan", "filesystem-scanning");
  assert.deepEqual(candidates.map((item) => item.installationId), [manifest.installations[3].id]);
});

test("reported diagnostics and omitted diagnostics independently limit scanned roots", () => {
  const manifest = inventoryFixture();
  for (const root of manifest.roots) root.status = "scanned";
  const reported = analyzeVariant(manifest);
  assert.deepEqual(reported.scope, {
    checkedInstallations: 7,
    hasScanLimitations: true,
    roots: manifest.roots,
    diagnostics: manifest.diagnostics,
    omittedDiagnostics: 0,
  });

  const omittedManifest = { ...manifest, diagnostics: [], omittedDiagnostics: 1 };
  const omitted = analyzeVariant(omittedManifest);
  assert.deepEqual(omitted.scope, { ...reported.scope, diagnostics: [], omittedDiagnostics: 1 });
  assert.deepEqual(omitted.steps, reported.steps);
});

test("unavailable roots keep their state and no longer contribute their missing installations", () => {
  for (const status of ["missing", "unreadable", "skipped_link"] as const) {
    const manifest = inventoryFixture();
    manifest.roots[1].status = status;
    assert.equal(validateInventoryManifest(manifest).ok, false, "V1 rejects a locator under an unavailable root");
    manifest.installations.splice(3, 1);
    manifest.installations[0].locations.pop();
    manifest.diagnostics = [];
    const result = analyzeVariant(manifest);

    assert.deepEqual(result.scope.roots.map((root) => root.status), ["scanned", status]);
    assert.equal(result.scope.checkedInstallations, 6);
    assert.equal(result.scope.hasScanLimitations, true);
    assert.deepEqual(requirement(result, "scan", "filesystem-scanning").candidates, []);
    assert.deepEqual(requirement(result, "import-review", "local-import").candidates, []);
    assert.deepEqual(requirement(result, "import-review", "evidence-navigation").candidates, []);
  }
});
