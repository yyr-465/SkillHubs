import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { syncDocumentLanguage } from "../src/i18n/syncDocumentLanguage.ts";
import { localSkillId } from "../src/lib/localSkillId.ts";
import { pickSkillDirectory } from "../src/lib/localSkills.ts";

const root = { lang: "en" };
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { documentElement: root },
});

syncDocumentLanguage("zh");
assert.equal(root.lang, "zh-CN");
syncDocumentLanguage("en");
assert.equal(root.lang, "en");
delete (globalThis as { document?: unknown }).document;

const duplicateLeafPaths = [
  "LocalSkills/shared/SKILL.md",
  "LocalSkills/nested/shared/SKILL.md",
];
const localIds = duplicateLeafPaths.map(localSkillId);
assert.equal(new Set(localIds).size, duplicateLeafPaths.length);
assert.ok(localIds.every((id) => id.startsWith("_local_")));
assert.ok(localIds.every((id) => !/[/%]/.test(id)));

console.log("Web language and local Skill identity regression tests passed.");

function setBrowserGlobal(t: TestContext, name: "window" | "document", value: object) {
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => { Reflect.deleteProperty(globalThis, name); });
}

const validSkill = "---\nname: Useful\ndescription: Imported from a folder\n---\n# Read me";
const unreadable = () => { throw new DOMException("Access denied", "NotAllowedError"); };
const emptyResult = { skills: [], contents: {}, errors: [] };

test("native picker keeps readable Skills when a file and a subfolder cannot be read", async (t) => {
  const browser = {
    async showDirectoryPicker() {
      assert.equal(this, browser);
      return {
        name: "Local",
        async *entries() {
          yield ["SKILL.md", { kind: "file", getFile: unreadable }];
          yield ["private", { kind: "directory", entries: unreadable }];
          yield ["valid", { kind: "directory", entries: () => [
            ["skill.MD", { kind: "file", getFile: () => ({ text: () => validSkill }) }],
          ] }];
        },
      };
    },
  };
  setBrowserGlobal(t, "window", browser);
  const result = await pickSkillDirectory();
  assert.deepEqual(result.skills.map(skill => skill.name), ["Useful"]);
  assert.equal(result.contents[localSkillId("Local/valid/skill.MD")], "# Read me");
  assert.equal(result.errors.length, 2);
});

test("native picker distinguishes user cancellation from access and root traversal failures", async (t) => {
  const browser = { showDirectoryPicker: async (): Promise<unknown> => {
    throw new DOMException("Cancelled", "AbortError");
  } };
  setBrowserGlobal(t, "window", browser);
  assert.deepEqual(await pickSkillDirectory(), emptyResult);

  browser.showDirectoryPicker = unreadable;
  await assert.rejects(pickSkillDirectory(), { name: "NotAllowedError" });
  browser.showDirectoryPicker = async () => ({
    name: "Local",
    entries() { throw new DOMException("Cannot enumerate", "AbortError"); },
  });
  await assert.rejects(pickSkillDirectory(), { name: "AbortError" });
});

function openFolderInput(t: TestContext) {
  const input = {
    files: [] as { name: string; webkitRelativePath: string; text: () => string }[],
    onchange: undefined as (() => Promise<void> | void) | undefined,
    oncancel: undefined as (() => void) | undefined,
    setAttribute() {},
    click() {},
  };
  setBrowserGlobal(t, "window", {});
  setBrowserGlobal(t, "document", { createElement: () => input });
  return input;
}

test("folder input skips unreadable files and imports remaining names and bodies", async (t) => {
  const input = openFolderInput(t);
  const pending = pickSkillDirectory();
  input.files = [
    { name: "SKILL.md", webkitRelativePath: "Local/broken/SKILL.md", text: unreadable },
    { name: "ignore.txt", webkitRelativePath: "Local/ignore.txt", text: unreadable },
    { name: "skill.MD", webkitRelativePath: "Local/valid/skill.MD", text: () => validSkill },
  ];
  await input.onchange!();
  const result = await pending;
  assert.deepEqual(result.skills.map(skill => skill.name), ["Useful"]);
  assert.equal(result.contents[localSkillId("Local/valid/skill.MD")], "# Read me");
  assert.equal(result.errors.length, 1);
});

test("cancelling the folder input settles the import without replacing the current catalog", async (t) => {
  const input = openFolderInput(t);
  const pending = pickSkillDirectory();
  assert.equal(typeof input.oncancel, "function");
  input.oncancel!();
  assert.deepEqual(await pending, emptyResult);
});
