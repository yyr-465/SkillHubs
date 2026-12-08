import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, release, totalmem, version } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { preview } from "vite";
import { createFixture, removeFixture, scanFixture } from "./fixture.ts";

const { values: options } = parseArgs({ options: {
  build: { type: "string", default: "dist" },
  screenshots: { type: "string" },
  synthetic: { type: "boolean" },
  translation: { type: "boolean" },
} });
const repo = fileURLToPath(new URL("../../", import.meta.url));
const pagesBase = "/SkillHubs/";
const exampleFile = fileURLToPath(new URL("example-manifest.json", import.meta.url));
const example = JSON.parse(readFileSync(exampleFile, "utf8"));
const edgeBinary = process.env.SKILLHUB_M1_EDGE ?? join(
  process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe",
);
const screenshotDir = options.screenshots && resolve(options.screenshots);
const scratch = createFixture();
const profile = join(scratch.directory, "edge-profile");
let edge;
let server;
let socket;
let closeBrowser;

async function until(check, label, timeout = 7_000) {
  const stop = performance.now() + timeout;
  while (performance.now() < stop) {
    const result = await check();
    if (result) return result;
    await delay(30);
  }
  throw new Error(`Timed out while checking ${label}`);
}

async function connect() {
  // The file contains a port opened by this isolated Edge process, not a URL from imported data.
  const port = await until(() => {
    if (edge.exitCode !== null) throw new Error(`Edge exited with ${edge.exitCode}`);
    try {
      return Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split(/\r?\n/u)[0]);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }, "Edge DevTools port");
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3_000) })
    .catch((error) => { throw error.cause ?? error; });
  const targets = await response.json();
  const endpoint = new URL(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  assert.equal(endpoint.hostname, "127.0.0.1");
  assert.equal(endpoint.port, String(port));
  socket = new WebSocket(endpoint);
  await until(() => {
    if (socket.readyState === WebSocket.CLOSED) throw new Error("Edge debugging socket closed during connection");
    return socket.readyState === WebSocket.OPEN;
  }, "Edge debugging socket");

  const pending = new Map();
  const events = [];
  let id = 0;
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const callback = pending.get(message.id);
      if (callback) {
        pending.delete(message.id);
        callback(message);
      }
    } else {
      events.push(message);
    }
  });
  function send(method, params = {}) {
    const request = ++id;
    return new Promise((done, fail) => {
      const deadline = setTimeout(() => {
        pending.delete(request);
        fail(new Error(`No Edge response for ${method}`));
      }, 7_000);
      pending.set(request, ({ error, result }) => {
        clearTimeout(deadline);
        if (error) fail(new Error(`${method}: ${error.message}`));
        else done(result);
      });
      socket.send(JSON.stringify({ id: request, method, params }));
    });
  }
  async function inspect(fn, ...args) {
    const data = await send("Runtime.evaluate", {
      expression: `(${fn})(...${JSON.stringify(args)})`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (data.exceptionDetails) throw new Error(data.exceptionDetails.exception?.description ?? data.exceptionDetails.text);
    return data.result.value;
  }
  return { send, inspect, events };
}

// Observe app-visible browser operations, and measure from the actual file input change to a painted summary.
function instrumentPage() {
  window.m1QA = { writes: [], elapsed: null, reads: 0 };
  const watch = (target, names) => {
    for (const name of names) {
      const original = target[name];
      target[name] = function (...args) {
        window.m1QA.writes.push(name);
        return original.apply(this, args);
      };
    }
  };
  watch(Storage.prototype, ["setItem", "removeItem", "clear"]);
  watch(IDBFactory.prototype, ["open", "deleteDatabase"]);
  watch(CacheStorage.prototype, ["open", "delete"]);
  watch(Cache.prototype, ["put", "add", "addAll", "delete"]);
  const blobRead = Blob.prototype.arrayBuffer;
  Blob.prototype.arrayBuffer = function (...args) {
    window.m1QA.reads++;
    return blobRead.apply(this, args);
  };
  document.addEventListener("change", (event) => {
    if (!event.target.matches("input[type=file]") || !event.target.files?.length) return;
    const previous = document.querySelector("#inventory-summary");
    const started = performance.now();
    const observer = new MutationObserver(() => {
      const current = document.querySelector("#inventory-summary");
      if (!current || current === previous) return;
      observer.disconnect();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.m1QA.elapsed = performance.now() - started;
      }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 2_000);
  }, true);
}

function selectLanguage(value) {
  const select = document.querySelector("aside select");
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

const summaryCounts = () => [...document.querySelectorAll("#inventory-summary dd")].map((el) => Number(el.textContent));
const installationCount = () => document.querySelectorAll("#inventory-installations [id^=installation-]").length;
const allLinks = () => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));

let browserLog = "";
try {
  const buildDir = resolve(repo, options.build);
  server = await preview({
    configFile: false, base: pagesBase, root: repo, build: { outDir: buildDir },
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  const address = server.httpServer.address();
  const origin = `http://127.0.0.1:${address.port}`;
  edge = spawn(edgeBinary, [
    "--headless=new", "--no-first-run", "--disable-background-networking", "--disable-extensions",
    "--disable-breakpad", "--disable-crash-reporter", "--disable-gpu", "--remote-debugging-port=0",
    `--user-data-dir=${profile}`, "about:blank",
  ], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  edge.on("error", (error) => { browserLog += error.message + "\n"; });
  edge.stderr.on("data", (data) => { browserLog += data.toString(); });
  const { send, inspect, events } = await connect();
  closeBrowser = () => send("Browser.close");
  await send("Page.enable", { enableFileChooserOpenedEvent: true });
  await send("Page.bringToFront");
  await send("DOM.enable");
  await send("Network.enable");
  await send("Page.setInterceptFileChooserDialog", { enabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${instrumentPage})();` });
  const browser = await send("Browser.getVersion");

  async function viewport(width, height) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }
  async function screenshot(name) {
    if (!screenshotDir) return;
    mkdirSync(screenshotDir, { recursive: true });
    const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const prefix = options.translation ? "translation-" : "";
    writeFileSync(join(screenshotDir, `m1-${prefix}${name}.png`), Buffer.from(shot.data, "base64"));
  }
  async function noHorizontalOverflow() {
    assert.deepEqual(await inspect(() => {
      const title = document.querySelector("#inventory-title");
      const route = title.parentElement.parentElement;
      return [...route.querySelectorAll("section, button, code, select, input:not([hidden])")].flatMap((el) => {
        const rect = el.getBoundingClientRect();
        return rect.left < -1 || rect.right > window.innerWidth + 1 ? [el.textContent.trim().slice(0, 64)] : [];
      });
    }), []);
  }
  async function press(key, code, virtualKey, modifiers) {
    const fields = { key, code, windowsVirtualKeyCode: virtualKey, modifiers };
    if (key === "Enter") {
      await send("Input.dispatchKeyEvent", { type: "keyDown", text: "\r", unmodifiedText: "\r", ...fields });
    } else {
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...fields });
    }
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...fields });
  }
  async function clickButton(label, keyboard = false) {
    const found = await inspect((text, focusOnly) => {
      const button = [...document.querySelectorAll("button")].find((node) => node.textContent.trim() === text);
      if (!button || button.disabled) return false;
      if (focusOnly) button.focus();
      else button.click();
      return true;
    }, label, keyboard);
    assert.equal(found, true, label);
    if (keyboard) await press("Enter", "Enter", 13);
  }
  async function choose(label, path) {
    const start = events.length;
    await clickButton(label, true);
    const event = await until(() => events.slice(start).find((message) => message.method === "Page.fileChooserOpened"), "keyboard file chooser");
    await send("DOM.setFileInputFiles", { files: [path], backendNodeId: event.params.backendNodeId });
  }
  async function search(selector, value) {
    await until(() => inspect((selector) => {
      const input = document.querySelector(selector);
      input?.focus();
      return !!input;
    }, selector), "search input");
    await press("a", "KeyA", 65, 2);
    await press("Backspace", "Backspace", 8);
    if (value) await send("Input.insertText", { text: value });
  }
  async function expectCounts(expected) {
    await until(async () => JSON.stringify(await inspect(summaryCounts)) === JSON.stringify(expected), "overview metrics");
  }
  async function clear() {
    await clickButton("Clear inventory", true);
    assert.deepEqual(await inspect(summaryCounts), []);
    assert.equal(await inspect(() => document.activeElement.textContent.trim()), "Choose inventory file");
  }
  async function openInventoryFromDashboard() {
    await until(async () => (await inspect(allLinks)).includes("#/inventory"), "dashboard inventory entry");
    await inspect(() => document.querySelector('a[href="#/inventory"]').click());
    await until(() => inspect(() => document.querySelector("#inventory-title")?.textContent), "inventory re-entry");
  }
  async function expectNarrowNavigation(label, expanded) {
    assert.deepEqual(await inspect(() => {
      const toggle = document.querySelector('aside button[aria-controls]');
      const panel = document.getElementById(toggle.getAttribute("aria-controls"));
      const sidebar = toggle.closest("aside").getBoundingClientRect();
      const main = document.querySelector("main").getBoundingClientRect();
      const { clientWidth, scrollWidth } = document.documentElement;
      return {
        label: toggle.textContent.trim(),
        expanded: toggle.getAttribute("aria-expanded"),
        panelVisible: panel.getClientRects().length > 0,
        fullWidth: main.left === 0 && main.right === clientWidth,
        inFlow: sidebar.bottom <= main.top,
        pageFits: scrollWidth <= clientWidth,
      };
    }), { label, expanded: String(expanded), panelVisible: expanded, fullWidth: true, inFlow: true, pageFits: true });
  }
  async function expectWrappedInventoryValues(path, hash) {
    assert.deepEqual(await inspect((path, hash) => {
      return ["#inventory-evidence details", "#inventory-installations [id^=installation-]"].flatMap((cards) =>
        [path, hash].map((value) => {
          const code = [...document.querySelectorAll(`${cards} code`)].find((element) => element.textContent === value);
          if (!code) return false;
          const bounds = code.closest(cards).getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(code);
          const lines = [...range.getClientRects()];
          return new Set(lines.map(({ top }) => top)).size > 1 &&
            lines.every(({ left, right }) => left >= bounds.left && right <= bounds.right);
        }));
    }, path, hash), [true, true, true, true], "full path and hash wrap inside evidence and installation cards");
  }

  await viewport(1440, 1000);
  await send("Page.navigate", { url: origin + pagesBase + "#/inventory" });
  await until(() => inspect(() => document.querySelector("#inventory-title")?.textContent), "empty inventory");
  assert.deepEqual(await inspect(summaryCounts), []);
  assert.deepEqual(await inspect(() => {
    const sidebar = document.querySelector("aside");
    const panel = sidebar.querySelector("nav");
    return {
      toggleVisible: sidebar.querySelector("button[aria-controls]").getClientRects().length > 0,
      panelVisible: panel.getClientRects().length > 0,
      sidebarPosition: getComputedStyle(sidebar).position,
      sidebarWidth: sidebar.offsetWidth,
      contentLeft: document.querySelector("main").getBoundingClientRect().left,
    };
  }), { toggleVisible: false, panelVisible: true, sidebarPosition: "fixed", sidebarWidth: 224, contentLeft: 224 });
  await inspect(() => document.querySelector('aside a[href="#/"]').focus());
  await press("Enter", "Enter", 13);
  await openInventoryFromDashboard();
  await screenshot("empty-desktop");
  const longPath = "版本说明/" + "inventory".repeat(22) + "/SKILL.md";
  const responsiveExample = structuredClone(example);
  responsiveExample.installations[2].locations[0].relativePath = longPath;
  const responsiveFile = join(scratch.directory, "responsive-inventory.json");
  writeFileSync(responsiveFile, JSON.stringify(responsiveExample));
  await choose("Choose inventory file", responsiveFile);
  await expectCounts([3, 2, 2]);
  await noHorizontalOverflow();
  await screenshot("synthetic-desktop");
  await viewport(390, 844);
  await expectNarrowNavigation("Show navigation", false);
  await clickButton("Show navigation", true);
  await expectNarrowNavigation("Hide navigation", true);
  await press("Tab", "Tab", 9);
  assert.equal(await inspect(() => document.activeElement.textContent.trim()), "Dashboard");
  await press("Escape", "Escape", 27);
  await expectNarrowNavigation("Show navigation", false);
  assert.equal(await inspect(() => document.activeElement.textContent.trim()), "Show navigation");
  await press("Tab", "Tab", 9);
  assert.equal(await inspect(() => document.activeElement.textContent.trim()), "Choose inventory file");

  await clickButton("Show navigation");
  await inspect(selectLanguage, "zh");
  await until(() => inspect(() => document.querySelector("#inventory-title").textContent === "本地 Skills 盘点"), "Chinese inventory");
  await expectNarrowNavigation("收起导航", true);
  await clickButton("收起导航", true);
  await expectNarrowNavigation("展开导航", false);
  await clickButton("展开导航", true);
  await inspect(selectLanguage, "en");
  await expectNarrowNavigation("Hide navigation", true);
  await clickButton("Hide navigation");

  await inspect(() => {
    document.querySelectorAll("#inventory-evidence details").forEach((detail) => { detail.open = true; });
    document.querySelector("#inventory-evidence").scrollIntoView();
  });
  await until(() => inspect(() => [...document.querySelectorAll("#inventory-evidence details")].every(
    (detail) => detail.querySelector("button"))), "synthetic evidence");
  await noHorizontalOverflow();
  await expectWrappedInventoryValues(longPath, example.installations[0].skillMdSha256);
  // Observe the clipboard API boundary without changing the host clipboard.
  await inspect(() => {
    window.m1QA.copied = [];
    window.m1QA.rejectCopy = false;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          if (window.m1QA.rejectCopy) throw new DOMException("Fixture denied clipboard access", "NotAllowedError");
          window.m1QA.copied.push(text);
        },
      },
    });
  });
  await clickButton("Copy location", true);
  await until(() => inspect(() => document.activeElement.closest("li")?.querySelector('[role="status"]')?.textContent === "Copied"), "copy success feedback");
  assert.deepEqual(await inspect(() => window.m1QA.copied), [
    `group/release-notes/SKILL.md\t${example.roots[0].id}\nrelease-notes/SKILL.md\t${example.roots[1].id}`,
  ], "copies all locations for one installation");
  await until(() => inspect(() => document.activeElement.closest("li")?.querySelector('[role="status"]')?.textContent === ""), "copy feedback clears");

  await clickButton("Show navigation");
  await inspect(selectLanguage, "zh");
  await clickButton("收起导航");
  await inspect(() => {
    window.m1QA.rejectCopy = true;
    const buttons = [...document.querySelectorAll("#inventory-evidence details:last-of-type button")];
    buttons.filter((button) => button.textContent.trim() === "复制定位信息").at(-1).focus();
  });
  await press("Enter", "Enter", 13);
  await until(() => inspect(() => document.activeElement.closest("li")?.querySelector('[role="status"]')?.textContent === "复制失败，请重试。"), "copy failure feedback");
  assert.equal(await inspect(() => window.m1QA.copied.length), 1);
  await inspect(() => { window.m1QA.rejectCopy = false; });
  await press("Enter", "Enter", 13);
  await until(() => inspect(() => document.activeElement.closest("li")?.querySelector('[role="status"]')?.textContent === "已复制"), "copy retry feedback");
  assert.equal(await inspect(() => window.m1QA.copied.at(-1)), `${longPath}\t${example.roots[1].id}`);
  await noHorizontalOverflow();
  await inspect(() => { delete navigator.clipboard; });
  await clickButton("展开导航");
  await inspect(selectLanguage, "en");
  await clickButton("Hide navigation");
  await screenshot("synthetic-narrow");
  await clear();
  await clickButton("Show navigation", true);
  await press("Tab", "Tab", 9);
  await press("Enter", "Enter", 13);
  await until(() => inspect(() => location.hash === "#/"), "mobile dashboard navigation");
  assert.equal(await inspect(() => document.activeElement.textContent.trim()), "Show navigation");
  await openInventoryFromDashboard();
  await expectNarrowNavigation("Show navigation", false);
  await viewport(1440, 1000);

  if (options.synthetic) {
    console.log(JSON.stringify({ edge: browser.product, synthetic: "pass", responsiveNavigation: "pass", copyLocation: "pass" }));
  } else {
    const requestStart = events.length;
    await inspect(() => { window.m1QA.writes.length = 0; });
    const storageContents = async () => ({
      local: Object.entries(localStorage).sort(),
      session: Object.entries(sessionStorage).sort(),
      indexed: await indexedDB.databases(),
      caches: await caches.keys(),
      cookies: document.cookie,
    });
    const beforeStorage = await inspect(storageContents);
    const groupingRoot = join(scratch.directory, "grouping-root");
    const recoveredFile = join(scratch.directory, "grouping-inventory.json");
    mkdirSync(join(groupingRoot, "SKILL.md"), { recursive: true });
    mkdirSync(join(groupingRoot, "kept"));
    writeFileSync(join(groupingRoot, "kept", "SKILL.md"), "---\nname: Recovered Skill\ndescription: Synthetic sibling package\n---\n");
    const recovered = spawnSync(process.execPath, ["local-agent/scan.ts", "--no-defaults", "--root", groupingRoot,
      "--output", recoveredFile], { cwd: repo, encoding: "utf8", timeout: 20_000, windowsHide: true });
    assert.ifError(recovered.error);
    assert.equal(recovered.status, 0, recovered.stderr);
    await choose("Choose inventory file", recoveredFile);
    await expectCounts([1, 1, 1]);
    assert.equal(await inspect(installationCount), 1);
    assert.match(await inspect(() => {
      const row = document.querySelector("#inventory-installations [id^=installation-]");
      row.scrollIntoView({ block: "center" });
      return row.textContent;
    }), /kept\/SKILL\.md/u);
    await screenshot("recovered-installation");
    await clear();

    const empty = join(scratch.directory, "zero-installations.json");
    writeFileSync(empty, JSON.stringify({ ...example, roots: [example.roots[1]], diagnostics: [], installations: [] }));
    await choose("Choose inventory file", empty);
    await expectCounts([0, 0, 1]);
    assert.match(await inspect(() => document.querySelector("#inventory-installations").textContent), /No valid installations/);
    await screenshot("zero-installations");
    await clear();

    const cliTimes = [];
    const edgeTimes = [];
    let manifest;
    let manifestPath;
    for (let sample = 0; sample < 3; sample++) {
      manifestPath = join(scratch.directory, `inventory-${sample}.json`);
      const result = scanFixture(scratch, manifestPath);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      cliTimes.push(result.elapsedMs);
      assert.ok(result.elapsedMs <= 5_000);
      manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      await inspect(() => { window.m1QA.elapsed = null; });
      await choose("Choose inventory file", manifestPath);
      await expectCounts([200, 198, 8]);
      const ms = await until(() => inspect(() => window.m1QA.elapsed), "painted imported overview");
      edgeTimes.push(ms);
      assert.ok(ms <= 1_000);
      if (sample < 2) await clear();
    }
    console.log(JSON.stringify({
      browser: browser.product, node: process.version, windows: `${version()} ${release()}`,
      arch: process.arch, cpu: cpus()[0]?.model, threads: cpus().length, ramGiB: totalmem() / 2 ** 30,
      translationConfigured: !!options.translation,
      cliMs: cliTimes.map(Math.round), edgeMs: edgeTimes.map(Math.round),
    }));

    assert.equal(await inspect(() => document.querySelectorAll("#inventory-coverage > ul > li").length), 10);
    assert.equal(await inspect(() => document.querySelectorAll("#inventory-diagnostics li").length), 5);
    await screenshot("inventory-desktop");
    await press("Tab", "Tab", 9);
    assert.equal(await inspect(() => document.activeElement.textContent.trim()), "Clear inventory");
    const unsupported = join(scratch.directory, "unsupported.json");
    writeFileSync(unsupported, JSON.stringify({ ...example, schemaVersion: 2 }));
    await choose("Choose inventory file", unsupported);
    assert.match(await until(() => inspect(() => document.querySelector("[role=alert]")?.textContent), "version error"), /version/i);
    await expectCounts([200, 198, 8]);
    const tooBig = join(scratch.directory, "oversize.json");
    writeFileSync(tooBig, Buffer.alloc(8 * 1024 * 1024 + 1, 32));
    const readsBefore = await inspect(() => window.m1QA.reads);
    await choose("Choose inventory file", tooBig);
    assert.match(await until(() => inspect(() => document.querySelector("[role=alert]")?.textContent), "file-size error"), /8 MiB/i);
    assert.equal(await inspect(() => window.m1QA.reads), readsBefore);
    await expectCounts([200, 198, 8]);
    await screenshot("invalid-keeps-results");

    assert.equal(await inspect(installationCount), 50);
    await clickButton("Next page", true);
    assert.match(await inspect(() => document.querySelector("#inventory-installations [role=status]").textContent), /51.*100.*200/);
    await search("#inventory-installations input", "skill-199/SKILL.md");
    await until(async () => await inspect(installationCount) === 1, "relative path search");
    assert.match(await inspect(() => document.querySelector("#inventory-installations [id^=installation-]").textContent), /inventory\.example\.invalid/);
    assert.equal(await inspect(() => document.querySelectorAll("#inventory-installations a, #inventory-installations img").length), 0);
    await search("#inventory-installations input", "");
    const codex = manifest.roots.find(({ kind }) => kind === "codex");
    await inspect((id) => {
      const input = document.querySelector("#inventory-installations select");
      input.value = id;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, codex.id);
    assert.equal(await inspect(installationCount), 40);
    assert.equal(await inspect(() => document.querySelectorAll("#inventory-evidence details").length), 3);
    await inspect(() => document.querySelectorAll("#inventory-evidence details").forEach((detail) => { detail.open = true; }));
    const evidence = await until(async () => {
      const groups = await inspect(() => [...document.querySelectorAll("#inventory-evidence details")].map((detail) =>
        [...detail.querySelectorAll("div > ul > li")].filter((node) => node.querySelector("button")).map((node) =>
          [...node.querySelectorAll("code bdi")].map((code) => code.textContent))));
      return groups.every((group) => group.length) && groups;
    }, "expanded evidence members");
    const ordinals = evidence.map((group) => group.map((paths) => {
      assert.ok(paths.length);
      const ordinals = [...new Set(paths.map((path) => Number(/skill-(\d{3})\/skill\.md$/iu.exec(path)?.[1])))];
      assert.equal(ordinals.length, 1);
      return ordinals[0];
    }).sort((a, b) => a - b));
    assert.deepEqual(ordinals[0], [1, 51, 91]);
    assert.deepEqual(ordinals.slice(1).sort((a, b) => a[0] - b[0]), [[1, 51, 91, 126], [156, 176]]);
    await viewport(390, 844);
    for (const [index, group] of evidence.entries()) {
      const [firstPath] = group[0];
      const row = manifest.installations.find(({ locations }) => locations.some(({ relativePath }) => relativePath === firstPath));
      assert.ok(row);
      await inspect((groupIndex) => document.querySelectorAll("#inventory-evidence details")[groupIndex].querySelector("button").focus(), index);
      await press("Enter", "Enter", 13);
      await until(() => inspect((id) => {
        const target = document.activeElement;
        const rect = target.getBoundingClientRect();
        return target.id === "installation-" + id && rect.top < innerHeight && rect.bottom > 0;
      }, row.id), `evidence group ${index + 1} focuses a visible installation`);
    }
    assert.equal(await inspect(() => document.querySelector("#inventory-installations select").value), "");
    await noHorizontalOverflow();
    await screenshot("evidence-focus-narrow");
    await viewport(1440, 1000);
    await clear();

    const requests = events.slice(requestStart).filter(({ method }) => method === "Network.requestWillBeSent").map(({ params }) => params.request.url);
    assert.deepEqual(requests, [], "import / review / clear must not request network resources");
    assert.deepEqual(await inspect(() => window.m1QA.writes), [], "import / review / clear must not use browser storage");
    assert.deepEqual(await inspect(storageContents), beforeStorage, "no inventory state may remain in browser storage");

    await choose("Choose inventory file", manifestPath);
    await expectCounts([200, 198, 8]);
    await inspect(() => { location.hash = "#/"; });
    await openInventoryFromDashboard();
    assert.deepEqual(await inspect(summaryCounts), []);
    await choose("Choose inventory file", manifestPath);
    await expectCounts([200, 198, 8]);
    if (!options.translation) {
      await viewport(390, 844);
      await clickButton("Show navigation", true);
      await inspect(selectLanguage, "zh");
      await until(() => inspect(() => document.querySelector("#inventory-title").textContent === "本地 Skills 盘点"), "Chinese inventory");
      assert.deepEqual(await inspect(() => [...document.querySelectorAll("#inventory-summary dt")].map(({ textContent }) => textContent)),
        ["安装位置数", "不同文件内容数", "扫描来源数"]);
      await clickButton("收起导航", true);
      await noHorizontalOverflow();
      await screenshot("inventory-chinese-narrow");
      await clickButton("展开导航", true);
      await inspect(selectLanguage, "en");
      await clickButton("Hide navigation", true);
      await viewport(1440, 1000);
    }
    await send("Page.reload");
    await until(async () => (await inspect(() => !!document.querySelector("#inventory-title"))) && (await inspect(summaryCounts)).length === 0, "reload discards inventory");
    assert.equal(await inspect(() => location.pathname + location.hash), pagesBase + "#/inventory");

    await inspect(() => { location.hash = "#/skills"; });
    await until(() => inspect(() => document.body.innerText.includes("Total 8 skills")), "public catalog");
    await search('input[placeholder^="Search skills"]', "Data Sanitizer");
    await until(() => inspect(() => document.body.innerText.includes("Total 1 skills")), "catalog search");
    await inspect(() => [...document.querySelectorAll("h3")].find((el) => el.textContent === "Data Sanitizer").click());
    await until(() => inspect(() => location.hash.includes("/skills/data-sanitizer")), "catalog detail");
    await until(() => inspect(() => document.body.innerText.includes("A checklist for handling untrusted input defensively.")), "catalog Original README");
    assert.equal(await inspect(() => document.body.innerText.includes("Translate to Chinese")), !!options.translation);

    await inspect(() => {
      Object.defineProperty(window, "showDirectoryPicker", { value: undefined, configurable: true });
      location.hash = "#/";
    });
    await until(() => inspect(() => document.body.innerText.includes("Load local Skill folder")), "manual directory control");
    const localRequestStart = events.length;
    const localFolder = join(scratch.directory, "local-skill-folder");
    cpSync(join(repo, "qa", "fixtures", "local-skill-folder"), localFolder, { recursive: true });
    const expectFolderSummary = (summary) => until(() => inspect((expected) => (
      [...document.querySelectorAll('[role="status"]')].some((status) => status.textContent === expected)
    ), summary), summary);
    const expectFolderFailures = (summary, reasons) => until(() => inspect((expected, rows) => {
      const details = [...document.querySelectorAll("details")].find((item) => item.querySelector("summary")?.textContent === expected);
      return details?.open && rows.every((text) => [...details.querySelectorAll("li")].some((row) => row.textContent === text));
    }, summary, reasons), summary);
    await choose("Load local Skill folder", localFolder);
    await expectFolderSummary("New: 5 · Unchanged (skipped): 0 · Updated: 0");
    await expectFolderFailures("Could not read or parse: 1", [
      "local-skill-folder/invalid/SKILL.md · Missing the opening --- metadata delimiter",
    ]);

    const changedFile = join(localFolder, "shared", "SKILL.md");
    writeFileSync(changedFile, readFileSync(changedFile, "utf8")
      .replace("name: Shared Name Skill", "name: Revised Shared Skill")
      .replace("LOCAL_SHARED_A_README_5510", "QA_UPDATED_README"));
    const addedFolder = join(localFolder, "new-skill");
    mkdirSync(addedFolder);
    writeFileSync(join(addedFolder, "SKILL.md"), "---\nname: Newly Imported Skill\n---\n# Added in the second pass\n");
    await inspect(() => {
      const readBuffer = File.prototype.arrayBuffer;
      window.m1QA.folderReadFailures = 0;
      File.prototype.arrayBuffer = function () {
        if (this.webkitRelativePath.endsWith("/api-review/SKILL.md")) {
          window.m1QA.folderReadFailures++;
          return Promise.reject(new DOMException("Fixture file unavailable", "NotReadableError"));
        }
        return readBuffer.call(this);
      };
    });
    await choose("Load local Skill folder", localFolder);
    await expectFolderSummary("New: 1 · Unchanged (skipped): 3 · Updated: 1");
    await expectFolderFailures("Could not read or parse: 2", [
      "local-skill-folder/api-review/SKILL.md · Could not read the file",
      "local-skill-folder/invalid/SKILL.md · Missing the opening --- metadata delimiter",
    ]);
    assert.equal(await inspect(() => window.m1QA.folderReadFailures), 1);

    await inspect(() => { location.hash = "#/skills"; });
    await search('input[placeholder^="Search skills"]', "");
    await until(() => inspect(() => document.body.innerText.includes("Total 6 skills")), "folder keeps previously readable skills without duplicates");
    await inspect(() => [...document.querySelectorAll("h3")].find((el) => el.textContent === "Revised Shared Skill").click());
    await until(() => inspect(() => document.body.innerText.includes("QA_UPDATED_README")), "updated folder skill markdown");
    await inspect(() => { location.hash = "#/"; });

    await inspect(selectLanguage, "zh");
    await until(() => inspect(() => document.body.innerText.includes("加载本地 Skill 目录")), "Chinese folder control");
    await choose("加载本地 Skill 目录", localFolder);
    await expectFolderSummary("新增导入 0 · 内容未变跳过 5 · 已更新覆盖 0");
    await expectFolderFailures("已跳过 2 个无法读取或解析的条目", [
      "local-skill-folder/api-review/SKILL.md · 无法读取文件",
      "local-skill-folder/invalid/SKILL.md · 缺少元数据的起始分隔符 ---",
    ]);
    assert.equal(await inspect(() => window.m1QA.folderReadFailures), 2);

    await inspect(selectLanguage, "en");
    await until(() => inspect(() => document.body.innerText.includes("Load local Skill folder")), "English folder control");
    await inspect(() => {
      Object.defineProperty(window, "showDirectoryPicker", {
        configurable: true,
        value: () => Promise.reject(new DOMException("Cancelled", "AbortError")),
      });
    });
    await clickButton("Load local Skill folder", true);
    await until(() => inspect(() => {
      const text = document.body.innerText;
      const load = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "Load local Skill folder");
      return load && !load.disabled && !text.includes("Unchanged (skipped):")
        && !text.includes("Failed to read:") && text.includes("Back to sample catalog");
    }), "cancel returns to the loaded folder without an error");
    await inspect(() => { location.hash = "#/skills"; });
    await search('input[placeholder^="Search skills"]', "");
    await until(() => inspect(() => document.body.innerText.includes("Total 6 skills")), "cancel preserves the six imported skills");
    await inspect(() => { location.hash = "#/"; });
    await openInventoryFromDashboard();
    await choose("Choose inventory file", join(repo, "qa", "m2", "inventory-v1.json"));
    await expectCounts([7, 6, 2]);
    const contract = '[data-workflow-step="contract"]';
    const schema = `${contract} [data-workflow-requirement="schema-validation"]`;
    async function activateReviewControl(selector, key = "Enter", virtualKey = 13) {
      await until(() => inspect((address) => {
        const element = document.querySelector(address);
        if (!element?.getClientRects().length || element.disabled) return false;
        element.focus();
        return document.activeElement === element;
      }, selector), "visible review control");
      await press(key, key, virtualKey);
    }
    await activateReviewControl("[data-workflow-select]", "End", 35);
    await activateReviewControl(`${contract} > summary`);
    await activateReviewControl(`${schema} [data-workflow-candidate] > summary`);
    await activateReviewControl(`${schema} [data-workflow-candidate][open] [data-workflow-action="confirm-candidate"]`);
    await until(() => inspect((selector) => document.querySelector(selector)?.dataset.workflowStatus === "confirmed_covered", schema),
      "confirmed workflow decision before leaving inventory");
    await activateReviewControl('aside a[href="#/skills"]');
    await until(() => inspect(() => document.body.innerText.includes("Total 6 skills")), "Catalog retains the six imported skills after workflow review");
    await until(() => inspect(() => [...document.querySelectorAll("h3")].some((heading) => heading.textContent === "Revised Shared Skill")),
      "Catalog retains the updated Skill after workflow review");
    await activateReviewControl('aside a[href="#/"]');
    await openInventoryFromDashboard();
    await expectCounts([]);
    assert.ok(await inspect(() => !document.querySelector("[data-workflow-select]")), "V1 workflow session is cleared on re-entry");
    await activateReviewControl('aside a[href="#/"]');
    await until(() => inspect(() => document.body.innerText.includes("Back to sample catalog")), "local catalog controls");
    await clickButton("Back to sample catalog", true);
    await inspect(() => { location.hash = "#/skills"; });
    await search('input[placeholder^="Search skills"]', "");
    await until(() => inspect(() => document.body.innerText.includes("Total 8 skills")), "restored public catalog");
    assert.equal(events.slice(localRequestStart).some(({ method, params }) => (
      method === "Network.requestWillBeSent" && params.request.url.includes("/catalog/skills/_local_")
    )), false, "local Skill detail stays off the network");
    console.log(JSON.stringify({
      partialFolderImport: {
        addedUnchangedUpdated: "pass",
        bilingualFailureDetails: "pass",
        cancelPreservesSix: "pass",
        inventoryRoundTrip: "pass",
        restoreEightSamples: "pass",
      },
    }));
    console.log(JSON.stringify({ inventory: "pass", networkRequests: requests.length, storageOperations: 0, legacy: "pass" }));
  }
} catch (error) {
  console.error(browserLog.split(/\r?\n/u).filter(Boolean).slice(0, 4).join("\n"));
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    if (socket?.readyState === WebSocket.OPEN) await closeBrowser?.().catch(() => undefined);
    socket?.close();
    if (edge?.pid) {
      const edgeExited = () => edge.exitCode !== null || edge.signalCode !== null;
      // Browser.close can acknowledge the command before Windows releases the profile.
      await until(edgeExited, "Edge shutdown", 3_000).catch(() => {
        if (!edgeExited()) edge.kill();
      });
      await until(edgeExited, "Edge termination", 3_000);
    }
  } finally {
    await server?.close();
  }
  await removeFixture(scratch, { maxRetries: 8, retryDelay: 250 });
}
