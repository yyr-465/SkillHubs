import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { syncDocumentLanguage } from "../src/i18n/syncDocumentLanguage.ts";
import { localSkillId } from "../src/lib/localSkillId.ts";
import { isSameLocalFolder, pickSkillDirectory, reconcileLocalSkills } from "../src/lib/localSkills.ts";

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
            ["skill.MD", { kind: "file", getFile: () => new Blob([validSkill]) }],
          ] }];
        },
      };
    },
  };
  setBrowserGlobal(t, "window", browser);
  const result = await pickSkillDirectory();
  assert.ok(result);
  assert.deepEqual(result.entries.map(({ skill }) => skill.name), ["Useful"]);
  assert.equal(result.entries[0].skill.id, localSkillId("Local/valid/skill.MD"));
  assert.equal(result.entries[0].body, "# Read me");
  assert.deepEqual(result.failures, [
    { path: "Local/SKILL.md", reason: "fileUnreadable" },
    { path: "Local/private", reason: "folderUnreadable" },
  ]);
});

test("native picker distinguishes user cancellation from access and root traversal failures", async (t) => {
  const browser = { showDirectoryPicker: async (): Promise<unknown> => {
    throw new DOMException("Cancelled", "AbortError");
  } };
  setBrowserGlobal(t, "window", browser);
  assert.equal(await pickSkillDirectory(), null);

  browser.showDirectoryPicker = unreadable;
  await assert.rejects(pickSkillDirectory(), { name: "NotAllowedError" });
  browser.showDirectoryPicker = async () => ({
    name: "Local",
    entries() { throw new DOMException("Cannot enumerate", "AbortError"); },
  });
  await assert.rejects(pickSkillDirectory(), { name: "AbortError" });
});

function folderFile(path: string, content: BlobPart) {
  const file = new File([content], path.split("/").at(-1)!);
  return Object.defineProperty(file, "webkitRelativePath", { value: path });
}

function openFolderInput(t: TestContext) {
  const input = {
    files: [] as File[],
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
  const broken = folderFile("Local/broken/SKILL.md", "");
  broken.arrayBuffer = unreadable;
  input.files = [
    broken,
    folderFile("Local/ignore.txt", "Ignored"),
    folderFile("Local/valid/skill.MD", validSkill),
    folderFile("Local/invalid-utf8/SKILL.md", new Uint8Array([0xff])),
    folderFile("Local/missing/SKILL.md", "# Missing metadata"),
    folderFile("Local/unclosed/SKILL.md", "---\nname: Unclosed"),
  ];
  await input.onchange!();
  const result = await pending;
  assert.ok(result);
  assert.equal(result.source.name, "Local");
  assert.deepEqual(result.entries.map(({ skill }) => skill.name), ["Useful"]);
  assert.equal(result.entries[0].body, "# Read me");
  assert.deepEqual(result.failures, [
    { path: "Local/broken/SKILL.md", reason: "fileUnreadable" },
    { path: "Local/invalid-utf8/SKILL.md", reason: "invalidEncoding" },
    { path: "Local/missing/SKILL.md", reason: "missingFrontMatter" },
    { path: "Local/unclosed/SKILL.md", reason: "unclosedFrontMatter" },
  ]);
});

test("cancelling the folder input settles the import without replacing the current catalog", async (t) => {
  const input = openFolderInput(t);
  const pending = pickSkillDirectory();
  assert.equal(typeof input.oncancel, "function");
  input.oncancel!();
  assert.equal(await pending, null);
});

test("folder retries skip identical bytes and replace only updated relative paths", async (t) => {
  const input = openFolderInput(t);
  const read = async (files: File[]) => {
    const pending = pickSkillDirectory();
    input.files = files;
    await input.onchange!();
    const result = await pending;
    assert.ok(result);
    return result;
  };
  const pathA = "Local/same/SKILL.md";
  const pathB = "Local/nested/same/SKILL.md";
  const pathC = "Local/retry/SKILL.md";
  const pathD = "Local/prior/SKILL.md";
  const first = await read([
    folderFile(pathA, validSkill), folderFile(pathB, validSkill),
    folderFile(pathC, "Invalid"), folderFile(pathD, validSkill),
  ]);
  const initial = reconcileLocalSkills(new Map(), first.entries);
  assert.deepEqual([initial.added, initial.unchanged, initial.updated, initial.entries.size], [3, 0, 0, 3]);

  const updated = validSkill.replace("# Read me", "# Updated");
  const retry = await read([
    folderFile(pathA, updated), folderFile(pathB, validSkill),
    folderFile(pathC, validSkill), folderFile(pathD, "Damaged"),
  ]);
  const merged = reconcileLocalSkills(initial.entries, retry.entries);
  assert.deepEqual([merged.added, merged.unchanged, merged.updated, merged.entries.size], [1, 1, 1, 4]);
  assert.equal(merged.entries.get(localSkillId(pathA))?.body, "# Updated");
  assert.equal(merged.entries.get(localSkillId(pathB)), initial.entries.get(localSkillId(pathB)));
  assert.equal(merged.entries.get(localSkillId(pathD)), initial.entries.get(localSkillId(pathD)));
  assert.equal(initial.entries.get(localSkillId(pathA))?.body, "# Read me");

  const repeated = reconcileLocalSkills(merged.entries, retry.entries);
  assert.deepEqual([repeated.added, repeated.unchanged, repeated.updated, repeated.entries.size], [0, 3, 0, 4]);
  assert.deepEqual(repeated.entries, merged.entries);
});

test("native handles distinguish folders with the same name when available", async () => {
  const first = {} as FileSystemDirectoryHandle;
  const second = {} as FileSystemDirectoryHandle;
  first.isSameEntry = async (other) => other === first;
  const previous = { name: "Local", handle: first };
  assert.equal(await isSameLocalFolder(previous, { name: "Local", handle: second }), false);
  assert.equal(await isSameLocalFolder(previous, { name: "Local", handle: first }), true);
  assert.equal(await isSameLocalFolder(previous, { name: "Local" }), true);
  assert.equal(await isSameLocalFolder(previous, { name: "Other" }), false);
});
