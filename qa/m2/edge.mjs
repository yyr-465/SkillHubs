import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, openAsBlob, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { instrumentPage, until, withEdge } from "./edge-runtime.mjs";
import { analyzeInventory, readInventory } from "../../src/lib/inventory.ts";
import { inventoryDeliveryWorkflow } from "../../src/lib/inventoryWorkflow.ts";
import { analyzeWorkflowCoverage } from "../../src/lib/workflowCoverage.ts";

const { values: options } = parseArgs({ options: {
  build: { type: "string", default: "dist" },
  screenshots: { type: "string" },
  translation: { type: "boolean" },
  "real-manifest": { type: "string" },
} });
assert.ok(!(options["real-manifest"] && options.screenshots), "Real-manifest mode cannot save screenshots");
const repo = fileURLToPath(new URL("../../", import.meta.url));
const base = "/SkillHubs/";
const inventoryFile = fileURLToPath(new URL("inventory-v1.json", import.meta.url));
const readJSON = (path) => JSON.parse(readFileSync(path, "utf8"));
const inventory = readJSON(inventoryFile);
const workflow = readJSON(new URL("workflow.json", import.meta.url));
const { reviewActions, result: frozenResult } = readJSON(new URL("analysis-example.json", import.meta.url));
const digits = (number) => String(number).repeat(64);
const row = (stepId, requirementId) => `[data-workflow-step="${stepId}"] [data-workflow-requirement="${requirementId}"]`;
const candidate = (selector, id) => `${selector} [data-workflow-candidate="${id}"]`;
const action = (selector, name) => `${selector} [data-workflow-action="${name}"]`;
const gapSelector = "[data-workflow-gap]";
const contractRow = row("contract", "schema-validation");
const releaseRow = row("release", "pages-release-verification");
const manualRow = row("verify", "user-acceptance");
const optionalRow = row("legacy-picker", "native-picker-testing");
const picker = '[data-workflow-step="legacy-picker"]';
const localeCopy = {
  en: { choose: "Choose inventory file", clear: "Clear inventory", lang: "en" },
  zh: { choose: "选择盘点清单", clear: "清除盘点", lang: "zh-CN" },
};

const scratchParent = realpathSync(tmpdir());
const scratch = mkdtempSync(join(scratchParent, "skillhub-m22-"));
function variant(name, change) {
  const data = structuredClone(inventory);
  change(data);
  const path = join(scratch, `${name}.json`);
  writeFileSync(path, JSON.stringify(data));
  return path;
}
const invalid = variant("invalid", (data) => { data.schemaVersion = 2; });
const empty = variant("empty", (data) => {
  data.installations = [];
  data.diagnostics = [];
  data.roots.forEach((root) => { root.status = "scanned"; });
});
const diagnosed = variant("diagnosed", (data) => {
  data.roots.forEach((root) => { root.status = "scanned"; });
});
const omitted = variant("omitted", (data) => {
  data.roots.forEach((root) => { root.status = "scanned"; });
  data.diagnostics = [];
  data.omittedDiagnostics = 3;
});
const markupText = `This does not provide <b>synthetic fixture design</b>.\n${"A".repeat(180)}`;
const longPath = `${"letters".repeat(17)}/SKILL.md`;
const hostile = variant("literal-metadata", (data) => {
  data.installations[5].description = markupText;
  data.installations[5].locations[0].relativePath = longPath;
});
const delayed = variant("delayed", () => {});

function createControls({ send, inspect, events }) {
  const summary = () => inspect(() => [...document.querySelectorAll("#inventory-summary dd")].map((node) => Number(node.textContent)));
  const gaps = () => inspect((selector) => [...document.querySelectorAll(selector)].map((node) => node.dataset.workflowGap), gapSelector);
  const text = (selector) => inspect((address) => document.querySelector(address)?.textContent, selector);
  const exists = (selector) => inspect((address) => !!document.querySelector(address), selector);
  const status = (selector) => inspect((address) => document.querySelector(address)?.dataset.workflowStatus, selector);
  async function expectStatus(selector, expected) {
    await until(async () => await status(selector) === expected, `${selector} status ${expected}`);
  }
  async function expectCounts(expected) {
    await until(async () => JSON.stringify(await summary()) === JSON.stringify(expected), `inventory metrics ${expected}`);
  }
  async function press(key, shift = false) {
    const codes = {
      Enter: ["Enter", 13], Tab: ["Tab", 9], " ": ["Space", 32],
      Home: ["Home", 36], End: ["End", 35], Escape: ["Escape", 27],
    };
    const [code, windowsVirtualKeyCode] = codes[key];
    const fields = { key, code, windowsVirtualKeyCode, modifiers: shift ? 8 : 0 };
    await send("Input.dispatchKeyEvent", key === "Enter"
      ? { type: "keyDown", text: "\r", unmodifiedText: "\r", ...fields }
      : { type: "rawKeyDown", ...fields });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...fields });
  }
  async function focus(selector) {
    await until(() => inspect((address) => {
      const target = document.querySelector(address);
      if (!target?.getClientRects().length || target.disabled) return false;
      target.focus();
      return document.activeElement === target;
    }, selector), `focus on ${selector}`);
  }
  async function tabTo(selector, { shift = false, stops = 80 } = {}) {
    for (let stop = 0; stop <= stops; stop++) {
      if (await inspect((address) => document.activeElement.matches(address), selector)) return;
      await press("Tab", shift);
    }
    assert.fail(`Keyboard tab order did not reach ${selector}`);
  }
  async function activate(selector, { tab = false, shift = false, key = "Enter" } = {}) {
    if (tab) await tabTo(selector, { shift });
    else await focus(selector);
    await press(key);
  }
  async function byLabel(label) {
    await until(() => inspect((label) => {
      const button = [...document.querySelectorAll("button")].find((node) => node.textContent.trim() === label);
      if (!button) return false;
      button.focus();
      return document.activeElement === button;
    }, label), `button ${label}`);
    await press("Enter");
  }
  async function choose(label, path) {
    const start = events.length;
    await byLabel(label);
    const event = await until(() => events.slice(start).find(({ method }) => method === "Page.fileChooserOpened"), "file chooser opened by keyboard");
    await send("DOM.setFileInputFiles", { files: [path], backendNodeId: event.params.backendNodeId });
  }
  async function select(selector, value) {
    assert.ok(await inspect((address, value) => {
      const control = document.querySelector(address);
      if (!control || ![...control.options].some((option) => option.value === value)) return false;
      control.focus();
      control.value = value;
      control.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }, selector, value), `select ${value} in ${selector}`);
  }
  async function openDetails(selector, { tab = false } = {}) {
    if (await exists(`${selector}[open]`)) return;
    await activate(`${selector} > summary`, { tab });
    await until(() => exists(`${selector}[open]`), `open ${selector}`);
  }
  async function ensureVisibleFocus(selector) {
    const active = await until(() => inspect((address) => {
      const element = document.activeElement;
      if (!element.matches(address)) return false;
      const rect = element.getBoundingClientRect();
      const visible = rect.top < innerHeight && rect.bottom > 0 && rect.left >= -1 && rect.right <= innerWidth + 1;
      const heading = element.querySelector("h2, h3, h4, summary") ?? element;
      const title = heading.getBoundingClientRect();
      const headingVisible = title.top >= 0 && title.bottom <= innerHeight && title.left >= -1 && title.right <= innerWidth + 1;
      const style = getComputedStyle(element);
      const outlined = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
      return visible && headingVisible && { outlined, keyboardFocus: element.matches(":focus-visible") };
    }, selector), `visible focus on ${selector}`);
    assert.deepEqual(active, { outlined: true, keyboardFocus: true }, `visible keyboard indicator for ${selector}`);
  }
  function viewport(width) {
    return send("Emulation.setDeviceMetricsOverride", { width, height: width === 390 ? 844 : 1_000, deviceScaleFactor: 1, mobile: false });
  }
  async function assertWrapping() {
    const overflow = await inspect(() => [...document.querySelectorAll(
      "[data-workflow-review], [data-workflow-review] button, [data-workflow-review] select, [data-workflow-review] summary, [data-workflow-raw], [data-inventory-location]",
    )].filter((node) => {
      const rect = node.getBoundingClientRect();
      const visible = rect.width > 0 && rect.height > 0 && node.checkVisibility();
      return visible && (rect.left < -1 || rect.right > innerWidth + 1
        || (node.matches("[data-workflow-raw], [data-inventory-location]") && node.scrollWidth > node.clientWidth + 1));
    }).map((node) => node.textContent.trim().slice(0, 80)));
    assert.deepEqual(overflow, [], "review evidence and controls fit the viewport");
  }
  async function screenshot(name, selector) {
    if (!options.screenshots) return;
    if (selector) await inspect((address) => document.querySelector(address)?.scrollIntoView({ block: "start" }), selector);
    const directory = resolve(options.screenshots);
    mkdirSync(directory, { recursive: true });
    const image = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    writeFileSync(join(directory, `${name}.png`), Buffer.from(image.data, "base64"));
  }
  return { summary, gaps, text, exists, status, expectStatus, expectCounts, press, focus, tabTo, activate, byLabel,
    choose, select, openDetails, ensureVisibleFocus, viewport, assertWrapping, screenshot };
}

async function accept(client, url) {
  const { send, inspect, events } = client;
  const controls = createControls(client);
  const { select, choose, expectCounts, expectStatus, gaps, text, exists, activate, openDetails, ensureVisibleFocus,
    viewport, assertWrapping, screenshot, byLabel } = controls;
  for (const domain of ["Page", "DOM", "Network", "DOMStorage"]) await send(`${domain}.enable`);
  await send("Page.bringToFront");
  await send("Page.setInterceptFileChooserDialog", { enabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${instrumentPage})();` });
  const browser = await send("Browser.getVersion");
  await viewport(1440);
  await send("Page.navigate", { url: `${url}#/inventory` });
  await until(() => inspect(() => document.readyState === "complete" && !!document.querySelector("#inventory-title")), "ready inventory page");
  await expectCounts([]);
  assert.equal(await exists("[data-workflow-select]"), false);

  async function changeLanguage(locale) {
    const toggle = 'button[aria-controls="sidebar-navigation"]';
    const language = "#sidebar-navigation label:first-of-type select";
    const narrow = await inspect((selector) => !!document.querySelector(selector)?.getClientRects().length, toggle);
    if (narrow) {
      assert.ok(await exists(`${toggle}[aria-expanded="false"]`), "narrow navigation starts closed");
      await activate(toggle);
      await until(() => exists(`${toggle}[aria-expanded="true"]`), "keyboard opens narrow navigation");
      await controls.tabTo(language);
      await controls.press(locale === "en" ? "Home" : "End");
    } else {
      await controls.focus(language);
      await controls.press(locale === "en" ? "Home" : "End");
    }
    await until(() => inspect((lang) => document.documentElement.lang === lang, localeCopy[locale].lang), `${locale} localization ready`);
    if (narrow) {
      await controls.press("Escape");
      await until(() => inspect((selector) => document.activeElement.matches(`${selector}[aria-expanded="false"]`), toggle),
        "keyboard closes narrow navigation and returns focus");
    }
  }
  async function chooseWorkflow(path, locale = "en", counts = [7, 6, 2]) {
    await inspect(() => { window.m2QA.previousChooser = document.querySelector("[data-workflow-select]"); });
    await choose(localeCopy[locale].choose, path);
    await until(() => inspect(() => {
      const chooser = document.querySelector("[data-workflow-select]");
      return !!chooser && chooser !== window.m2QA.previousChooser;
    }), "the successful import mounts a fresh review session");
    await expectCounts(counts);
    await select("[data-workflow-select]", workflow.id);
    await until(() => exists("[data-workflow-scope]"), "workflow analysis");
  }
  async function clear(locale = "en") {
    await byLabel(localeCopy[locale].clear);
    await expectCounts([]);
    assert.equal(await exists("[data-workflow-select]"), false);
    assert.equal(await inspect(() => document.activeElement.textContent.trim()), localeCopy[locale].choose);
  }
  function openStep(stepId, tab = false) {
    return openDetails(`[data-workflow-step="${stepId}"]`, { tab });
  }
  async function confirmGap(rowSelector, checkEitherAlone = false) {
    await activate(action(rowSelector, "open-gap"));
    const goal = action(rowSelector, "goal-relevant");
    const availability = action(rowSelector, "availability-checked");
    const submit = action(rowSelector, "confirm-gap");
    await until(() => exists(submit), "gap confirmation form rendered");
    if (checkEitherAlone) {
      assert.equal(await exists(`${submit}:disabled`), true);
      await activate(goal, { tab: true, key: " " });
      assert.equal(await exists(`${submit}:disabled`), true);
      await expectStatus(rowSelector, "pending");
      await activate(goal, { key: " " });
    }
    await activate(availability, { key: " " });
    assert.equal(await exists(`${submit}:disabled`), true);
    if (checkEitherAlone) await expectStatus(rowSelector, "pending");
    await activate(goal, { key: " " });
    await activate(submit, { tab: true });
    await expectStatus(rowSelector, "confirmed_gap");
  }
  async function confirmCandidate(rowSelector, id) {
    const details = candidate(rowSelector, id);
    await openDetails(details);
    await controls.focus(`${details} > summary`);
    await activate(action(details, "confirm-candidate"), { tab: true });
    await expectStatus(rowSelector, "confirmed_covered");
  }
  async function confirmManually(rowSelector, id) {
    await activate(action(rowSelector, "open-manual"));
    await until(() => exists(action(rowSelector, "confirm-manual")), "manual confirmation form rendered");
    if (id) await select(action(rowSelector, "manual-installation"), id);
    await activate(action(rowSelector, "confirm-manual"), { tab: true });
    await expectStatus(rowSelector, "confirmed_covered");
  }
  async function revoke(rowSelector, tab = false) {
    await activate(action(rowSelector, "clear-decision"), { tab });
    await expectStatus(rowSelector, "pending");
  }

  function readStorageContents() {
    return inspect(async () => ({
      local: Object.entries(localStorage).sort(), session: Object.entries(sessionStorage).sort(),
      indexed: await indexedDB.databases(), caches: await caches.keys(), cookies: document.cookie,
    }));
  }
  async function observingReview(name, run) {
    const beforeStorage = await readStorageContents();
    const start = events.length;
    await inspect(() => { window.m2QA.storage.length = 0; window.m2QA.observe = true; });
    try { await run(); }
    finally { await inspect(() => { window.m2QA.observe = false; }); }
    const activity = events.slice(start);
    const requests = activity.filter(({ method }) => ["Network.requestWillBeSent", "Network.webSocketCreated", "Network.webTransportCreated"].includes(method))
      .map(({ params }) => params.request?.url ?? params.url);
    const changes = activity.filter(({ method }) => method.startsWith("DOMStorage.domStorageItem")).map(({ method }) => method);
    assert.equal(requests.length, 0, `${name} page network activity`);
    assert.equal(await inspect(() => window.m2QA.storage.length), 0, `${name} storage API operations`);
    assert.deepEqual(changes, [], `${name} DOMStorage mutations`);
    assert.ok(JSON.stringify(await readStorageContents()) === JSON.stringify(beforeStorage), `${name} persisted state`);
    return { name, networkRequests: requests.length, storageOperations: changes.length };
  }

  // A real request and Storage operations demonstrate that the observers detect calls.
  const probeStart = events.length;
  await inspect(async () => {
    const qa = window.m2QA;
    qa.observe = true;
    localStorage.setItem("skillhub-m22-qa", "probe");
    if (localStorage.getItem("skillhub-m22-qa") !== "probe") throw new Error("storage probe failed");
    localStorage.removeItem("skillhub-m22-qa");
    qa.observe = false;
    const response = await fetch(new URL("favicon.svg?m22-observer=probe", location.href));
    if (!response.ok) throw new Error("network probe failed");
  });
  await until(() => events.slice(probeStart).some(({ method, params }) =>
    method === "Network.requestWillBeSent" && params.request.url.includes("m22-observer=probe")), "unblocked network observer probe");
  assert.ok((await inspect(() => window.m2QA.storage)).includes("getItem"), "storage observer detects reads");
  assert.ok((await inspect(() => window.m2QA.storage)).includes("setItem"), "storage observer detects writes");

  if (options["real-manifest"]) {
    const path = resolve(options["real-manifest"]);
    const file = await openAsBlob(path).catch(() => null);
    assert.ok(file, "Real manifest file could not be opened");
    const imported = await readInventory(file);
    assert.ok(imported.ok, "Real manifest must pass the production V1 import boundary");
    const { manifest } = imported;
    const overview = analyzeInventory(manifest);
    const result = analyzeWorkflowCoverage({
      manifest, workflow: inventoryDeliveryWorkflow, includedOptionalStepIds: ["legacy-picker"],
    });
    const target = row("verify", "browser-e2e");
    const candidates = result.steps.find(({ stepId }) => stepId === "verify").requirements
      .find(({ requirementId }) => requirementId === "browser-e2e").candidates;
    assert.ok(candidates.length > 0, "The real trial needs a browser verification candidate");
    const lead = candidates[0];
    const details = candidate(target, lead.installationId);
    const installation = `#installation-${lead.installationId}`;
    await changeLanguage("en");
    const privacy = await observingReview("real trial", async () => {
      await chooseWorkflow(path, "en", [overview.installationCount, overview.contentCount, overview.sourceCount]);
      assert.equal(await exists('[data-workflow-scope="limited"]'), result.scope.hasScanLimitations);
      await openStep("legacy-picker");
      await activate(action(picker, "include-step"), { key: " " });
      await until(() => exists(row("legacy-picker", "folder-import-retry")), "retry verification row");
      await openStep("verify");
      await expectStatus(target, "pending");
      assert.equal(await inspect((selector) => document.querySelectorAll(selector).length, `${target} [data-workflow-candidate]`), candidates.length);
      try {
        await openDetails(details);
        // The browser opens <details> before React handles its toggle event and mounts the body.
        await until(() => exists(`${details} [data-workflow-locators] [data-inventory-location]`), "real candidate details rendered");
      } catch {
        throw new Error("Real candidate details did not finish opening");
      }
      const checks = await inspect((selector, paths, expected) => {
        const node = document.querySelector(selector);
        const locators = [...node.querySelectorAll("[data-workflow-locators] [data-inventory-location] code")];
        const evidence = [...node.querySelectorAll("[data-workflow-evidence]")].map((entry) => ({
          field: entry.dataset.workflowEvidence,
          text: entry.querySelector("[data-workflow-raw]").textContent,
          matchedPhrases: [...entry.querySelectorAll("[data-workflow-phrase]")].map((phrase) => phrase.textContent),
        }));
        return {
          locators: paths.length === locators.length && paths.every((path, index) => locators[index].textContent === path),
          evidence: JSON.stringify(evidence) === JSON.stringify(expected),
        };
      }, details, lead.locations.map(({ relativePath }) => relativePath), lead.evidence);
      assert.ok(checks.locators, "Real candidate displayed locator count, order or paths did not match");
      assert.ok(checks.evidence, "Real candidate displayed evidence fields, excerpts or phrases did not match");
      try {
        await activate(action(details, "view-installation"));
        await until(() => inspect((selector) => document.activeElement.matches(selector), installation), "installation focus");
      } catch {
        throw new Error("Real candidate did not navigate to its installation");
      }
      try {
        await activate(action(installation, "return-review"));
        await until(() => inspect((selector) => document.activeElement.matches(selector), target), "return to review");
      } catch {
        throw new Error("Real candidate did not return to its review row");
      }
      assert.deepEqual(await gaps(), []);
      await clear("en");
    });
    console.log(JSON.stringify({
      edge: browser.product, realTrial: "pass", installations: overview.installationCount,
      browserCandidates: candidates.length, verifiedLocators: lead.locations.length,
      scanLimited: result.scope.hasScanLimitations, ...privacy,
    }));
    return;
  }

  async function verifyCandidate(rowSelector, expected) {
    const selector = candidate(rowSelector, expected.installationId);
    await openDetails(selector);
    await until(() => exists(`${selector} [data-workflow-locators] [data-inventory-location]`), "candidate content rendered");
    assert.deepEqual(await inspect((address) => {
      const container = document.querySelector(address);
      return [...container.querySelectorAll("[data-workflow-evidence]")].map((entry) => ({
        field: entry.dataset.workflowEvidence,
        text: entry.querySelector("[data-workflow-raw]").textContent,
        matchedPhrases: [...entry.querySelectorAll("[data-workflow-phrase]")].map((phrase) => phrase.textContent),
      }));
    }, selector), expected.evidence);
    const locators = await inspect((address) => [...document.querySelector(address).querySelectorAll("[data-inventory-location]")]
      .filter((node) => !node.closest("[data-workflow-peers]"))
      .map((locator) => locator.textContent), selector);
    assert.equal(locators.length, expected.locations.length);
    expected.locations.forEach(({ relativePath }, index) => assert.ok(locators[index].includes(relativePath), relativePath));
    if (expected.declaredCompatibility) assert.ok((await text(selector)).includes(expected.declaredCompatibility));
    const peerText = await text(`${selector} [data-workflow-peers]`);
    if (expected.sameFileInstallationIds.length) {
      for (const id of expected.sameFileInstallationIds) {
        for (const { relativePath } of inventory.installations.find((install) => install.id === id).locations) {
          assert.ok(peerText?.includes(relativePath), `same hash peer locator ${relativePath}`);
        }
      }
    } else assert.equal(peerText, undefined);
  }
  async function verifyFrozen(locale, width) {
    await chooseWorkflow(inventoryFile, locale);
    assert.equal(await inspect(() => document.querySelectorAll("#inventory-coverage > ul > li").length), 2);
    assert.equal(await inspect(() => document.querySelectorAll("#inventory-diagnostics li").length), 1);
    assert.equal(await exists('[data-workflow-scope="limited"]'), true);
    assert.deepEqual(await gaps(), []);
    assert.equal(await exists(optionalRow), false);
    const summarySelector = '[data-workflow-step="contract"] > summary';
    const contractCopy = await text(summarySelector);
    if (locale === "en") assert.match(contractCopy, /shared inventory contract/i);
    else assert.match(contractCopy, /[\p{Script=Han}]{2,}/u);

    await openStep("contract", true);
    await expectStatus(contractRow, "pending");
    const expectedCandidates = frozenResult.steps.find((step) => step.stepId === "contract").requirements[0].candidates;
    assert.deepEqual(await inspect((address) => [...document.querySelector(address).querySelectorAll("[data-workflow-candidate]")]
      .map((entry) => entry.dataset.workflowCandidate), contractRow), expectedCandidates.map(({ installationId }) => installationId));
    const first = candidate(contractRow, digits(1));
    await openDetails(first, { tab: true });
    for (const entry of expectedCandidates) await verifyCandidate(contractRow, entry);
    const view = action(first, "view-installation");
    await screenshot(`${width}-${locale}-candidates`, first);
    await assertWrapping();
    const installation = `#installation-${digits(1)}`;
    await controls.focus(`${first} > summary`);
    await activate(view, { tab: true });
    await ensureVisibleFocus(installation);
    await activate(action(installation, "return-review"), { tab: true });
    await ensureVisibleFocus(contractRow);
    await screenshot(`${width}-${locale}-returned-focus`);

    await openStep("verify");
    await activate(action(manualRow, "browse-installations"));
    await ensureVisibleFocus("#inventory-installations-heading");
    await activate(action("#inventory-installations", "return-review"), { tab: true });
    await ensureVisibleFocus(manualRow);

    for (const { stepId, requirementId, review } of reviewActions) {
      const selector = row(stepId, requirementId);
      await openStep(stepId);
      if (review.status === "confirmed_gap") await confirmGap(selector, true);
      else if (review.basis === "manual") await confirmManually(selector, review.installationId);
      else await confirmCandidate(selector, review.installationId);
      assert.deepEqual(await inspect((address) => {
        const { workflowStatus, workflowBasis, workflowInstallation } = document.querySelector(address).dataset;
        return { status: workflowStatus, basis: workflowBasis ?? null, installationId: workflowInstallation || null };
      }, selector), { status: review.status, basis: review.basis ?? null, installationId: review.installationId ?? null });
    }
    for (const { stepId, requirements } of frozenResult.steps) {
      if (requirements.length) await openStep(stepId);
      for (const { requirementId, review } of requirements) await expectStatus(row(stepId, requirementId), review.status);
    }
    await expectStatus(row("release", "browser-e2e"), "pending");
    const release = frozenResult.steps.find((step) => step.stepId === "release").requirements[0];
    await verifyCandidate(releaseRow, release.candidates[0]);
    const releaseCandidate = candidate(releaseRow, digits(5));
    const compatibilityLabel = locale === "en" ? /match(?:es)? in declared compatibility/i : /兼容性/u;
    assert.match(await text(releaseCandidate), compatibilityLabel);

    const [gap] = frozenResult.confirmedGaps;
    assert.deepEqual(await gaps(), [`${gap.stepId}/${gap.requirementId}`]);
    const label = await text(gapSelector);
    const releaseStep = workflow.steps.find((step) => step.id === "release");
    const definition = releaseStep.requirements.find((requirement) => requirement.id === gap.requirementId);
    if (locale === "en") for (const expected of [releaseStep.label, definition.label, definition.outcome]) assert.ok(label.includes(expected), expected);
    await screenshot(`${width}-${locale}-confirmed-gap`, gapSelector);
    await activate(action(gapSelector, "go-to-gap"));
    await ensureVisibleFocus(releaseRow);
    await revoke(releaseRow, true);
    assert.deepEqual(await gaps(), []);
    await assertWrapping();
    await clear(locale);
  }

  const privacyRuns = [];
  for (const width of [1440, 390]) {
    await viewport(width);
    for (const locale of ["en", "zh"]) {
      await changeLanguage(locale);
      privacyRuns.push(await observingReview(`${width}/${locale}`, () => verifyFrozen(locale, width)));
      console.log(JSON.stringify({ workflow: "pass", width, locale, replayedActions: reviewActions.length,
        networkRequests: 0, storageOperations: 0, keyboardLanguage: "pass" }));
    }
  }

  await viewport(1440);
  await changeLanguage("en");
  await chooseWorkflow(inventoryFile);
  await openStep("contract");
  await confirmCandidate(contractRow, digits(1));

  // Invalid and cancelled selections keep the active revision. An identical successful import replaces it.
  await choose(localeCopy.en.choose, invalid);
  await until(() => text('[role="alert"]'), "invalid import feedback");
  await expectStatus(contractRow, "confirmed_covered");
  const cancelCount = await inspect(() => window.m2QA.cancelEvents);
  await send("Page.setInterceptFileChooserDialog", { enabled: true, cancel: true });
  try {
    await byLabel(localeCopy.en.choose);
    await until(async () => await inspect(() => window.m2QA.cancelEvents) > cancelCount, "native file input cancel event");
  } finally {
    await send("Page.setInterceptFileChooserDialog", { enabled: true, cancel: false });
  }
  await expectCounts([7, 6, 2]);
  await expectStatus(contractRow, "confirmed_covered");
  await choose(localeCopy.en.choose, inventoryFile);
  await until(() => inspect(() => document.querySelector("[data-workflow-select]")?.value === ""), "same-file successful revision reset");
  await select("[data-workflow-select]", workflow.id);
  await openStep("contract");
  await expectStatus(contractRow, "pending");
  await confirmCandidate(contractRow, digits(1));
  await openStep("verify");
  await confirmManually(manualRow, digits(6));
  assert.equal(await inspect((address) => document.querySelector(address).dataset.workflowInstallation, manualRow), digits(6));
  const verifyProgress = '[data-workflow-step="verify"] [data-workflow-progress]';
  const beforeOptional = await text(verifyProgress);
  assert.ok(beforeOptional);
  const optionalAbility = row("verify", "translation-regression");
  await confirmGap(optionalAbility);
  assert.equal(await text(verifyProgress), beforeOptional, "optional ability is outside required progress");
  await openStep("legacy-picker");
  const include = action(picker, "include-step");
  await activate(include, { key: " " });
  await expectStatus(optionalRow, "pending");
  await confirmGap(optionalRow);
  assert.deepEqual(await gaps(), ["verify/translation-regression", "legacy-picker/native-picker-testing"]);
  await activate(include, { key: " " });
  await until(async () => !await exists(optionalRow), "skipped optional step removes review row");
  assert.deepEqual(await gaps(), ["verify/translation-regression"]);
  await activate(include, { key: " " });
  await expectStatus(optionalRow, "pending");
  await expectStatus(contractRow, "confirmed_covered");
  await expectStatus(manualRow, "confirmed_covered");
  await revoke(optionalAbility);
  assert.deepEqual(await gaps(), []);

  async function expectBanner(kind, diagnostics, omittedCount) {
    const selector = `[data-workflow-scope="${kind}"]`;
    const actual = await until(() => text(selector), `${kind} coverage banner`);
    assert.match(actual, new RegExp(`Diagnostics\\s*\\(${diagnostics}\\)`, "iu"));
    assert.match(actual, new RegExp(`omitted[^0-9]*${omittedCount}\\b`, "iu"));
  }
  for (const [path, fixtureSettings] of [
    [diagnosed, { kind: "limited", diagnostics: 1, omitted: 0, counts: [7, 6, 2] }],
    [omitted, { kind: "limited", diagnostics: 0, omitted: 3, counts: [7, 6, 2] }],
    [empty, { kind: "scanned", diagnostics: 0, omitted: 0, counts: [0, 0, 2] }],
  ]) {
    await chooseWorkflow(path, "en", fixtureSettings.counts);
    await expectBanner(fixtureSettings.kind, fixtureSettings.diagnostics, fixtureSettings.omitted);
    assert.deepEqual(await inspect(() => [...document.querySelectorAll("#inventory-coverage > ul > li > div span:last-child")]
      .map((status) => status.textContent)), ["Scanned", "Scanned"]);
    assert.deepEqual(await gaps(), []);
    await openStep("contract");
    await expectStatus(contractRow, "pending");
    if (!fixtureSettings.counts[0]) {
      assert.match(await text(contractRow), /No matching metadata/i);
      assert.equal(await exists(`${contractRow} [data-workflow-candidate]`), false);
    }
  }
  await viewport(390);
  await chooseWorkflow(hostile);
  await openStep("verify");
  const markupCandidate = candidate(row("verify", "fixture-design"), digits(6));
  await openDetails(markupCandidate);
  const rawSelector = `${markupCandidate} [data-workflow-raw]`;
  assert.equal(await until(() => text(rawSelector), "literal evidence rendered"), markupText);
  assert.equal(await exists(`${rawSelector} b`), false);
  assert.match(await text(`${markupCandidate} [data-inventory-location]`), new RegExp(longPath, "u"));
  await assertWrapping();
  await screenshot("390-en-literal-long-metadata", markupCandidate);
  await expectStatus(row("verify", "fixture-design"), "pending");
  assert.deepEqual(await gaps(), []);

  async function startDelayedFile() {
    await inspect((name) => { window.m2QA.delayFile = name; }, basename(delayed));
    await choose(localeCopy.en.choose, delayed);
    await until(() => inspect(() => window.m2QA.blockedReads.length === 1), "real File.arrayBuffer pending");
  }
  async function releaseDelayedFile() {
    const before = await inspect(() => window.m2QA.releasedReads);
    await inspect(() => {
      window.m2QA.delayFile = undefined;
      window.m2QA.blockedReads.splice(0).forEach((resolve) => resolve());
    });
    await until(async () => await inspect(() => window.m2QA.releasedReads) > before, "pending file read actually resolved");
    await inspect(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  await viewport(1440);
  await startDelayedFile();
  await clear();
  await releaseDelayedFile();
  assert.deepEqual(await controls.summary(), []);
  assert.equal(await exists("[data-workflow-select]"), false);

  await chooseWorkflow(inventoryFile);
  await openStep("contract");
  await confirmCandidate(contractRow, digits(1));
  await startDelayedFile();
  await inspect(() => { location.hash = "#/"; });
  await until(async () => !await exists("#inventory-title"), "inventory route unmounted");
  await releaseDelayedFile();
  await inspect(() => { location.hash = "#/inventory"; });
  await until(() => exists("#inventory-title"), "inventory route re-entered");
  assert.deepEqual(await controls.summary(), []);
  assert.equal(await exists("[data-workflow-select]"), false);

  await chooseWorkflow(inventoryFile);
  await openStep("contract");
  await confirmCandidate(contractRow, digits(1));
  await send("Page.reload");
  await until(() => inspect(() => document.readyState === "complete" && !!document.querySelector("#inventory-title")), "inventory after reload");
  await expectCounts([]);
  assert.equal(await exists("[data-workflow-select]"), false);

  // Change documents so Edge can restore the original JS heap from its back/forward cache.
  async function bfcache() {
    const awayUrl = `${url}favicon.svg?m22-bfcache=away`;
    const hereUrl = `${url}#/inventory`;
    const currentEntry = async () => {
      const { entries, currentIndex } = await send("Page.getNavigationHistory");
      return entries[currentIndex];
    };
    const navigated = (target) => until(() => inspect((address) => location.href === address && document.readyState === "complete", target)
      .catch(() => false), `navigation to ${target}`);
    const arm = async () => {
      await chooseWorkflow(inventoryFile);
      await openStep("contract");
      await confirmCandidate(contractRow, digits(1));
      await inspect(() => { window.m2QA.bfcacheProbe = true; });
    };
    const restore = async (entry, direction) => {
      const start = events.length;
      await send("Page.navigateToHistoryEntry", { entryId: entry.id });
      await navigated(hereUrl);
      await until(() => exists("#inventory-title"), `${direction} history return`);
      await expectCounts([]);
      assert.equal(await exists("[data-workflow-select]"), false);
      const restored = await inspect(() => window.m2QA.bfcacheProbe === true && window.m2QA.pageShows.includes(true));
      if (restored) return { direction, status: "pass", pageshowPersisted: true };
      const reasons = events.slice(start).filter(({ method }) => method === "Page.backForwardCacheNotUsed")
        .flatMap(({ params }) => params.notRestoredExplanations.map(({ reason }) => reason));
      return { direction, status: "unverified", pageshowPersisted: false, reasons };
    };

    await arm();
    const previousInventory = await currentEntry();
    await send("Page.navigate", { url: awayUrl });
    await navigated(awayUrl);
    const away = await currentEntry();
    const back = await restore(previousInventory, "back");

    await send("Page.navigateToHistoryEntry", { entryId: away.id });
    await navigated(awayUrl);
    await send("Page.navigate", { url: hereUrl });
    await navigated(hereUrl);
    await until(() => exists("#inventory-title"), "new inventory before forward observation");
    await arm();
    const nextInventory = await currentEntry();
    await send("Page.navigateToHistoryEntry", { entryId: away.id });
    await navigated(awayUrl);
    const forward = await restore(nextInventory, "forward");
    return [back, forward];
  }
  const cacheRestoration = await bfcache();
  if (options.translation) {
    await inspect(() => { location.hash = "#/skills/data-sanitizer"; });
    await until(() => inspect(() => document.body.innerText.includes("Translate to Chinese")), "translation-enabled build control");
  }
  console.log(JSON.stringify({
    edge: browser.product, node: process.version, arch: process.arch, translationConfigured: !!options.translation,
    workflow: "pass", reviewActions: reviewActions.length, privacyRuns, optionalStep: "pass", rowIsolation: "pass",
    diagnosticsAndZeroInstallations: "pass", literalEvidence: "pass", cancelledAndInvalidKeepReview: "pass",
    replacement: "pass", clearAndExitRejectDelayedRead: "pass", reload: "pass", cacheRestoration,
  }));
}

let runFailed = false;
try {
  await withEdge({ repo, build: resolve(repo, options.build), profile: join(scratch, "edge-profile"), base }, accept);
} catch (error) {
  runFailed = true;
  throw error;
} finally {
  try {
    const resolved = realpathSync(scratch);
    assert.equal(dirname(resolved), scratchParent, "QA scratch must stay under its temporary parent");
    assert.ok(basename(resolved).startsWith("skillhub-m22-"), "Unexpected QA scratch directory");
    await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  } catch (error) {
    if (!runFailed) throw error;
    console.error("Edge QA scratch cleanup also failed:", error.code ?? error.name);
  }
}
