import type { WorkflowDefinition } from "./workflowCoverage.ts";

export const inventoryDeliveryWorkflow: WorkflowDefinition = {
  id: "deliver-local-inventory",
  label: "Deliver local inventory import and evidence navigation",
  goal: "Ship local V1 inventory import with source evidence navigation in public SkillHub Web.",
  steps: [
    {
      id: "specify",
      label: "Specify the inventory review journey",
      outcome: "Define acceptance for import, evidence navigation and session privacy.",
      optional: false,
      requirements: [
        {
          id: "requirements-specification",
          label: "Requirements specification",
          outcome: "Write verifiable outcomes for the inventory workflow.",
          priority: "required",
          phrases: ["requirements specification", "acceptance criteria"],
        },
      ],
    },
    {
      id: "contract",
      label: "Define the shared inventory contract",
      outcome: "Validate V1 before using exported or imported installation metadata.",
      optional: false,
      requirements: [
        {
          id: "schema-validation",
          label: "Schema validation",
          outcome: "Validate V1 record shapes, source references and locators.",
          priority: "required",
          phrases: ["schema validation"],
        },
      ],
    },
    {
      id: "scan",
      label: "Implement local scan and export",
      outcome: "Export a V1 snapshot with installation IDs and source-relative locators.",
      optional: false,
      requirements: [
        {
          id: "filesystem-scanning",
          label: "Read-only filesystem scanning",
          outcome: "Discover valid Skill files in selected roots without modifying them.",
          priority: "required",
          phrases: ["read-only filesystem scanning"],
        },
      ],
    },
    {
      id: "import-review",
      label: "Implement Web import and evidence review",
      outcome: "Review a local snapshot and trace a candidate to its original installation.",
      optional: false,
      requirements: [
        {
          id: "local-import",
          label: "Local file import",
          outcome: "Select V1 JSON locally and retain the previous result when replacement fails.",
          priority: "required",
          phrases: ["local file import"],
        },
        {
          id: "evidence-navigation",
          label: "Evidence navigation",
          outcome: "Navigate from matching evidence to the installation and its source locators.",
          priority: "required",
          phrases: ["evidence navigation"],
        },
      ],
    },
    {
      id: "verify",
      label: "Verify with fixtures and a user trial",
      outcome: "Reproduce the expected end-to-end results and verify the user can finish the task.",
      optional: false,
      requirements: [
        {
          id: "fixture-design",
          label: "Synthetic fixture design",
          outcome: "Freeze examples and independent expectations before running validation.",
          priority: "required",
          phrases: ["synthetic fixture design"],
        },
        {
          id: "browser-e2e",
          label: "Browser end-to-end testing",
          outcome: "Test import, evidence, session privacy and regressions against the candidate build.",
          priority: "required",
          phrases: ["browser end-to-end testing", "browser automation", "devtools"],
        },
        {
          id: "user-acceptance",
          label: "User acceptance testing",
          outcome: "Check scan and review results against the user's independently stated expectations.",
          priority: "required",
          phrases: ["user acceptance testing"],
        },
        {
          id: "translation-regression",
          label: "Translation configuration regression",
          outcome: "Check inventory privacy with the adjacent translation option enabled when relevant.",
          priority: "optional",
          phrases: ["translation configuration regression"],
        },
      ],
    },
    {
      id: "release",
      label: "Verify Pages release",
      outcome: "Verify the reviewed commit and the served HTTPS experience.",
      optional: false,
      requirements: [
        {
          id: "pages-release-verification",
          label: "Pages release verification",
          outcome: "Verify the reviewed commit was built and deployed to the target Pages environment.",
          priority: "required",
          phrases: ["pages release verification"],
        },
        {
          id: "browser-e2e",
          label: "Browser end-to-end testing",
          outcome: "Smoke-test the inventory and evidence review flow on the deployed site.",
          priority: "required",
          phrases: ["browser end-to-end testing", "browser automation", "devtools"],
        },
      ],
    },
    {
      id: "legacy-picker",
      label: "Check the legacy folder picker",
      outcome: "Verify native directory selection when the legacy Catalog picker is part of the goal.",
      optional: true,
      requirements: [
        {
          id: "native-picker-testing",
          label: "Native directory picker testing",
          outcome: "Exercise the native Windows folder chooser and its fallback.",
          priority: "required",
          phrases: ["native directory picker testing"],
        },
        {
          id: "folder-import-retry",
          label: "Folder import retry verification",
          outcome: "Verify that retrying a partial folder import keeps prior results and reports the failed files.",
          priority: "optional",
          phrases: ["folder import retry", "partial import recovery", "partial import retry"],
        },
      ],
    },
  ],
};
