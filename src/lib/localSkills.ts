import type { Skill } from "@/store/skillStore";
import { withSuggestedCategory } from "./categorize.ts";
import { localSkillId } from "./localSkillId.ts";

export interface LocalSkillEntry {
  skill: Skill;
  body: string;
  sourceText: string;
}

export interface LocalFolderFailure {
  path: string;
  reason: "fileUnreadable" | "folderUnreadable" | "invalidEncoding" | "missingFrontMatter" | "unclosedFrontMatter";
}

export interface LocalFolderSource {
  name: string;
  handle?: FileSystemDirectoryHandle;
}

interface LocalFolderSelection {
  source: LocalFolderSource;
  entries: LocalSkillEntry[];
  failures: LocalFolderFailure[];
}

export async function isSameLocalFolder(previous: LocalFolderSource, next: LocalFolderSource): Promise<boolean> {
  if (previous.name !== next.name) return false;
  // The file input only exposes the root name inside webkitRelativePath.
  if (!previous.handle || !next.handle) return true;
  return previous.handle.isSameEntry(next.handle);
}

export function reconcileLocalSkills(previous: ReadonlyMap<string, LocalSkillEntry>, incoming: LocalSkillEntry[]) {
  const entries = new Map(previous);
  let added = 0;
  let unchanged = 0;
  let updated = 0;
  for (const entry of incoming) {
    const existing = entries.get(entry.skill.id);
    if (existing?.sourceText === entry.sourceText) {
      unchanged++;
      continue;
    }
    if (existing) updated++;
    else added++;
    entries.set(entry.skill.id, entry);
  }
  return { entries, added, unchanged, updated };
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n/);
}

// Mirrors scripts/generate-catalog.mjs: single-line "key: value" front matter.
function parseFrontMatter(content: string) {
  const lines = splitLines(content);
  if (lines[0].trim() !== "---") return { reason: "missingFrontMatter" } as const;
  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === "---") { end = i; break; }
  }
  if (end === -1) return { reason: "unclosedFrontMatter" } as const;
  const data: Record<string, string | null> = Object.create(null);
  for (let i = 1; i < end; i += 1) {
    const line = lines[i];
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value: string | null = line.slice(idx + 1).trim();
    const q0 = value.charAt(0);
    if ((q0 === '"' || q0 === "'") && value.endsWith(q0) && value.length >= 2) {
      value = value.slice(1, -1);
    }
    if (value === "" || value === "null" || value === "~") value = null;
    data[key] = value;
  }
  const body = lines.slice(end + 1).join("\n").trimStart();
  return { data, body };
}

function asStr(value: string | null | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  return null;
}

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

async function readSkill(selection: LocalFolderSelection, path: string, getFile: () => File | Promise<File>) {
  let bytes: ArrayBuffer;
  try {
    bytes = await (await getFile()).arrayBuffer();
  } catch {
    selection.failures.push({ path, reason: "fileUnreadable" });
    return;
  }
  let sourceText: string;
  try {
    sourceText = utf8.decode(bytes);
  } catch {
    selection.failures.push({ path, reason: "invalidEncoding" });
    return;
  }
  const parsed = parseFrontMatter(sourceText);
  if (parsed.reason) {
    selection.failures.push({ path, reason: parsed.reason });
    return;
  }
  const skill: Skill = {
    id: localSkillId(path),
    name: asStr(parsed.data.name) ?? path,
    description: asStr(parsed.data.description) ?? "",
    category: asStr(parsed.data.category),
    risk: asStr(parsed.data.risk),
    date_added: asStr(parsed.data.date_added),
    source_path: "",
    source: "local",
    favorite: false,
    icon: asStr(parsed.data.icon),
  };
  selection.entries.push({ skill: withSuggestedCategory(skill), body: parsed.body, sourceText });
}

async function walkDirectory(
  handle: FileSystemDirectoryHandle,
  relativePath: string,
  selection: LocalFolderSelection,
): Promise<void> {
  for await (const [name, entry] of handle.entries()) {
    const path = `${relativePath}/${name}`;
    if (entry.kind === "file" && name.toLowerCase() === "skill.md") {
      await readSkill(selection, path, () => (entry as FileSystemFileHandle).getFile());
    } else if (entry.kind === "directory") {
      try {
        await walkDirectory(entry as FileSystemDirectoryHandle, path, selection);
      } catch {
        selection.failures.push({ path, reason: "folderUnreadable" });
      }
    }
  }
}

type PickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
};

async function pickWithDirectoryPicker(pick: () => Promise<FileSystemDirectoryHandle>): Promise<LocalFolderSelection | null> {
  let root: FileSystemDirectoryHandle;
  try {
    root = await pick();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    throw error;
  }
  const selection: LocalFolderSelection = { source: { name: root.name, handle: root }, entries: [], failures: [] };
  await walkDirectory(root, root.name, selection);
  return selection;
}

async function pickWithWebkitDirectory(): Promise<LocalFolderSelection | null> {
  const files = await new Promise<File[]>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.setAttribute("webkitdirectory", "");
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.oncancel = () => resolve([]);
    input.click();
  });
  if (files.length === 0) return null;
  const [name] = files[0].webkitRelativePath.split("/");
  const selection: LocalFolderSelection = { source: { name }, entries: [], failures: [] };
  for (const file of files) {
    if (file.name.toLowerCase() !== "skill.md") continue;
    const path = file.webkitRelativePath || file.name;
    await readSkill(selection, path, () => file);
  }
  return selection;
}

export async function pickSkillDirectory(): Promise<LocalFolderSelection | null> {
  const showPicker = (window as PickerWindow).showDirectoryPicker;
  if (typeof showPicker === "function") {
    return pickWithDirectoryPicker(() => showPicker.call(window, { mode: "read" }));
  }
  return pickWithWebkitDirectory();
}
