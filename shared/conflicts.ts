// Mod conflicts: where two mods of a playset want the same file, the same id or the same words.
// Pure functions over file texts. Load order is the order of the list: a later mod wins.
import { parseLocLines } from "./loc.ts";

export interface ModFiles {
  name: string;
  files: Map<string, string>;
}
export type ConflictKind = "file" | "key" | "words";
export interface Conflict {
  kind: ConflictKind;
  /** how bad: a replaced file hides everything in the other mod's copy */
  level: "error" | "warning" | "info";
  /** the file or id both mods use */
  what: string;
  mods: string[];
  /** what happens */
  detail: string;
  /** what to do */
  advice: string;
}

/** Folders whose files add to the game's, so the same file name replaces, but different names merge. */
const MERGED = /^(common|events|history|interface|localisation|map|gfx|music|sound)\//;
const SKIP_FILES = /^(descriptor\.mod|thumbnail\.png|.*\.md|.*\.json|kaiserwerk\/.*)$/i;

const strip = (t: string) => t.replace(/#.*$/gm, "");

/** The ids a script file defines, by folder. Empty when the folder merges by file or is not tracked. */
export function definedIds(rel: string, text: string): string[] {
  const t = strip(text);
  const ids = new Set<string>();
  const add = (re: RegExp) => { for (const m of t.matchAll(re)) ids.add(m[1]); };
  if (rel.startsWith("events/")) add(/(?:country_event|news_event|state_event|unit_leader_event|operative_leader_event)\s*=\s*\{[^{}]*?\bid\s*=\s*([A-Za-z0-9_.]+)/g);
  else if (rel.startsWith("common/national_focus/")) add(/\b(?:focus|shared_focus)\s*=\s*\{\s*id\s*=\s*([A-Za-z0-9_]+)/g);
  else if (rel.startsWith("common/scripted_effects/") || rel.startsWith("common/scripted_triggers/")) add(/^([A-Za-z_]\w*)\s*=\s*\{/gm);
  else if (rel.startsWith("common/technologies/")) add(/^\t([A-Za-z_]\w*)\s*=\s*\{/gm);
  else if (rel.startsWith("common/characters/")) add(/^\t([A-Za-z_]\w*)\s*=\s*\{/gm);
  else if (rel.startsWith("common/ideas/")) add(/^\t\t([A-Za-z_]\w*)\s*=\s*\{/gm);
  else if (rel.startsWith("common/decisions/") && !rel.includes("categories")) add(/^\t([A-Za-z_]\w*)\s*=\s*\{/gm);
  else if (rel.startsWith("common/country_tags/")) add(/^([A-Z][A-Z0-9]{2})\s*=/gm);
  else if (rel.startsWith("common/ideologies/")) add(/^\t([A-Za-z_]\w*)\s*=\s*\{/gm);
  return [...ids];
}

const kindOfFolder = (rel: string) => rel.split("/").slice(0, 2).join("/");

export function findConflicts(mods: ModFiles[]): Conflict[] {
  const out: Conflict[] = [];
  const byFile = new Map<string, string[]>();
  const byId = new Map<string, Map<string, string[]>>();
  const loc = new Map<string, Map<string, string>>();

  for (const m of mods) {
    for (const [rel0, text] of m.files) {
      const rel = rel0.replace(/\\/g, "/");
      if (SKIP_FILES.test(rel) || !MERGED.test(rel)) continue;
      byFile.set(rel, [...(byFile.get(rel) ?? []), m.name]);
      for (const id of definedIds(rel, text)) {
        const key = `${kindOfFolder(rel)}|${id}`;
        const perMod = byId.get(key) ?? new Map<string, string[]>();
        perMod.set(m.name, [...(perMod.get(m.name) ?? []), rel]);
        byId.set(key, perMod);
      }
      if (rel.startsWith("localisation/") && rel.endsWith(".yml")) {
        for (const [k, v] of parseLocLines(text)) {
          const l = loc.get(k) ?? new Map<string, string>();
          l.set(m.name, v);
          loc.set(k, l);
        }
      }
    }
  }

  const fileConflict = new Set<string>();
  for (const [rel, names] of byFile) {
    const u = [...new Set(names)];
    if (u.length < 2) continue;
    fileConflict.add(rel);
    const bin = /\.(dds|tga|png|ogg|wav|mesh|bmp)$/i.test(rel);
    const soft = rel.startsWith("localisation/") && !rel.includes("/replace/");
    out.push({
      kind: "file", level: soft ? "info" : "error", what: rel, mods: u,
      detail: `${u.join(" and ")} both contain this file. Only the one that loads last is used (${u[u.length - 1]}); the other copy is ignored completely${bin ? "" : ", including everything else in it"}.`,
      advice: `Rename the file in your mod, or move ${u[u.length - 1] === u[0] ? "this mod" : "the mod you want to win"} lower in the launcher's list.`,
    });
  }
  for (const [key, perMod] of byId) {
    if (perMod.size < 2) continue;
    const mods2 = [...perMod.keys()];
    const files = [...perMod.values()].flat();
    // the same file name in both is already reported as a replaced file
    if (new Set(files).size === 1 && fileConflict.has(files[0])) continue;
    const id = key.split("|")[1];
    out.push({
      kind: "key", level: "error", what: id, mods: mods2,
      detail: `${mods2.join(" and ")} both define "${id}" (${key.split("|")[0]}). The game keeps one and logs an error for the other.`,
      advice: `Rename "${id}" in your mod, for example with a prefix such as kw_.`,
    });
  }
  for (const [k, perMod] of loc) {
    if (perMod.size < 2) continue;
    const vals = new Set(perMod.values());
    if (vals.size < 2) continue;
    out.push({
      kind: "words", level: "info", what: k, mods: [...perMod.keys()],
      detail: `${[...perMod.keys()].join(" and ")} give "${k}" different text. The later mod's text is shown.`,
      advice: "Fine if you meant to change the text. Otherwise rename the key in your mod.",
    });
  }
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return out.sort((a, b) => rank[a.level] - rank[b.level] || a.what.localeCompare(b.what));
}
