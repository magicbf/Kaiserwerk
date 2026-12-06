// Mod validator: finds the mistakes that make the game crash, ignore a file or show raw keys.
// Pure functions over file texts; the UI gathers the game data they compare against.
import { parseFocusFile } from "./focus.ts";
import { parseTechFile } from "./tech.ts";

export type Level = "error" | "warning";

export interface Issue {
  level: Level;
  file: string;
  line?: number;
  message: string;
  /** what to do about it, in plain words */
  hint?: string;
}

const lineAt = (src: string, i: number) => {
  let n = 1;
  for (let k = 0; k < i && k < src.length; k++) if (src.charCodeAt(k) === 10) n++;
  return n;
};

/** Braces and quotes: the game silently drops everything after a missing }. */
export function checkSyntax(file: string, src: string): Issue[] {
  const out: Issue[] = [];
  const stack: number[] = [];
  const n = src.length;
  for (let i = 0; i < n; i++) {
    const c = src[i];
    if (c === "#") {
      while (i < n && src[i] !== "\n") i++;
    } else if (c === '"') {
      const start = i;
      i++;
      while (i < n && src[i] !== '"' && src[i] !== "\n") {
        if (src[i] === "\\") i++;
        i++;
      }
      if (i >= n || src[i] === "\n") out.push({ level: "error", file, line: lineAt(src, start), message: "A quote is never closed on this line.", hint: 'Add the missing " at the end of the text.' });
    } else if (c === "{") stack.push(i);
    else if (c === "}") {
      if (!stack.length) out.push({ level: "error", file, line: lineAt(src, i), message: "This } has no matching {.", hint: "Remove it, or add the { it closes." });
      else stack.pop();
    }
  }
  for (const s of stack) out.push({ level: "error", file, line: lineAt(src, s), message: "This { is never closed; the game ignores everything after it.", hint: "Add the missing } at the end of the block." });
  return out;
}

/** Localisation files must be UTF-8 with BOM, named *_l_<lang>.yml, with a matching l_<lang>: header. */
export function checkLocFile(file: string, src: string): Issue[] {
  const out: Issue[] = [];
  const name = file.split("/").pop() ?? file;
  const fileLang = /_l_([a-z_]+)\.yml$/i.exec(name)?.[1];
  if (!fileLang) {
    out.push({ level: "error", file, message: "The game only reads text files whose name ends in _l_<language>.yml.", hint: `Rename it, for example to ${name.replace(/\.yml$/i, "")}_l_english.yml.` });
    return out;
  }
  if (src.charCodeAt(0) !== 0xfeff) out.push({ level: "error", file, line: 1, message: "The file is not saved as UTF-8 with BOM, so the game ignores it.", hint: "Save it again from Kaiserwerk's localisation editor, which adds the BOM." });
  const lines = src.replace(/^﻿/, "").split(/\r?\n/);
  const first = lines.findIndex((l) => l.trim() && !l.trim().startsWith("#"));
  const header = first >= 0 ? /^\s*l_([a-z_]+)\s*:\s*$/i.exec(lines[first])?.[1] : undefined;
  if (!header) out.push({ level: "error", file, line: first + 1, message: `The first line must be l_${fileLang}:`, hint: `Put l_${fileLang}: on the first line.` });
  else if (header.toLowerCase() !== fileLang.toLowerCase()) out.push({ level: "error", file, line: first + 1, message: `The header says l_${header} but the file name says ${fileLang}.`, hint: "Make the header and the file name use the same language." });
  const seen = new Map<string, number>();
  lines.forEach((l, i) => {
    if (i <= first || !l.trim() || l.trim().startsWith("#")) return;
    if (/^\S/.test(l)) out.push({ level: "warning", file, line: i + 1, message: "Lines under the header should start with a space.", hint: "Indent the line by one space." });
    const m = /^\s*([A-Za-z0-9_.\-]+):\d*\s*(.*)$/.exec(l);
    if (!m) {
      out.push({ level: "error", file, line: i + 1, message: "This line is not KEY: \"text\".", hint: 'Write it as  KEY:0 "text"' });
      return;
    }
    const rest = m[2].replace(/\s+#.*$/, "");
    if (!/^".*"$/.test(rest.trim())) out.push({ level: "error", file, line: i + 1, message: `The text of ${m[1]} is not in quotes.`, hint: 'Put the text between " quotes.' });
    if (seen.has(m[1])) out.push({ level: "warning", file, line: i + 1, message: `${m[1]} is defined twice in this file (also line ${seen.get(m[1])}).`, hint: "Keep one of them; the game uses only one." });
    else seen.set(m[1], i + 1);
  });
  return out;
}

/** Focus trees: references to focuses that do not exist, and ids used twice. */
export function checkFocusFiles(files: Map<string, string>, otherIds: Set<string>): { issues: Issue[]; ids: string[] } {
  const issues: Issue[] = [];
  const where = new Map<string, string>();
  const parsed = [...files].map(([file, src]) => {
    const f = parseFocusFile(src);
    return { file, src, all: [...f.trees.flatMap((t) => t.focuses), ...f.shared] };
  });
  for (const { file, all } of parsed)
    for (const f of all) {
      if (where.has(f.id)) issues.push({ level: "error", file, message: `Focus ${f.id} is also defined in ${where.get(f.id)}.`, hint: "Rename one of them; focus ids must be unique." });
      else where.set(f.id, file);
    }
  const known = (id: string) => where.has(id) || otherIds.has(id);
  for (const { file, src, all } of parsed)
    for (const f of all) {
      const line = lineAt(src, src.indexOf(`id = ${f.id}`));
      for (const id of f.prerequisites.flat()) if (!known(id)) issues.push({ level: "error", file, line, message: `${f.id} requires ${id}, which does not exist.`, hint: "Pick an existing focus in the focus tree editor." });
      for (const id of f.exclusive) if (!known(id)) issues.push({ level: "warning", file, line, message: `${f.id} is exclusive with ${id}, which does not exist.` });
      if (f.relativeTo && !known(f.relativeTo)) issues.push({ level: "error", file, line, message: `${f.id} is placed relative to ${f.relativeTo}, which does not exist.` });
      if (!f.icon) issues.push({ level: "warning", file, line, message: `${f.id} has no icon.`, hint: "Set an icon such as GFX_goal_generic_political_pressure." });
    }
  return { issues, ids: [...where.keys()] };
}

/** Technologies: paths, XOR and dependencies that point nowhere, ids used twice. */
export function checkTechFiles(files: Map<string, string>, otherIds: Set<string>, folders: Set<string>): { issues: Issue[]; ids: string[] } {
  const issues: Issue[] = [];
  const where = new Map<string, string>();
  const parsed = [...files].map(([file, src]) => ({ file, src, techs: parseTechFile(src).techs }));
  for (const { file, techs } of parsed)
    for (const t of techs) {
      if (where.has(t.id)) issues.push({ level: "error", file, message: `Technology ${t.id} is also defined in ${where.get(t.id)}.`, hint: "Rename one of them." });
      else where.set(t.id, file);
    }
  const known = (id: string) => where.has(id) || otherIds.has(id);
  for (const { file, src, techs } of parsed)
    for (const t of techs) {
      const line = lineAt(src, src.search(new RegExp(`^\\s*${t.id}\\s*=\\s*\\{`, "m")));
      for (const p of t.paths) if (!known(p.to)) issues.push({ level: "error", file, line, message: `${t.id} leads to ${p.to}, which does not exist.` });
      for (const x of t.xor) if (!known(x)) issues.push({ level: "warning", file, line, message: `${t.id} is exclusive with ${x}, which does not exist.` });
      for (const d of t.dependencies) if (!known(d)) issues.push({ level: "error", file, line, message: `${t.id} requires ${d}, which does not exist.` });
      for (const f of t.folders) if (folders.size && !folders.has(f.name)) issues.push({ level: "error", file, line, message: `${t.id} is in folder ${f.name}, which the game does not know.` });
      if (!t.folders.length && !t.doctrine) issues.push({ level: "warning", file, line, message: `${t.id} is in no research folder, so players never see it.` });
    }
  return { issues, ids: [...where.keys()] };
}

export interface StateLite {
  id: number;
  file: string;
  owner: string | null;
  provinces: number[];
}

/** States: provinces in two states, unknown owners, empty states, ids used twice. */
export function checkStates(states: StateLite[], modFiles: Set<string>, tags: Set<string>, seaProvinces: Set<number>): Issue[] {
  const issues: Issue[] = [];
  const stateOf = new Map<number, StateLite>();
  const byId = new Map<number, StateLite>();
  for (const s of states) {
    const mine = modFiles.has(s.file);
    const dup = byId.get(s.id);
    if (dup && (mine || modFiles.has(dup.file))) issues.push({ level: "error", file: s.file, message: `State id ${s.id} is also used by ${dup.file}.`, hint: "Give one of them a free id." });
    byId.set(s.id, s);
    if (!mine) {
      for (const p of s.provinces) if (!stateOf.has(p)) stateOf.set(p, s);
      continue;
    }
    if (!s.provinces.length) issues.push({ level: "error", file: s.file, message: `State ${s.id} has no provinces.`, hint: "Paint provinces into it on the map, or delete it." });
    if (s.owner && tags.size && !tags.has(s.owner)) issues.push({ level: "error", file: s.file, message: `State ${s.id} is owned by ${s.owner}, which is not a country.` });
    for (const p of s.provinces) {
      if (seaProvinces.has(p)) issues.push({ level: "error", file: s.file, message: `State ${s.id} contains sea province ${p}.`, hint: "Remove sea provinces from land states." });
      const other = stateOf.get(p);
      if (other && other.id !== s.id) issues.push({ level: "error", file: s.file, message: `Province ${p} is in state ${s.id} and also in state ${other.id} (${other.file}).`, hint: "A province can belong to one state only; repaint it on the map." });
      stateOf.set(p, s);
    }
  }
  return issues;
}

/** descriptor.mod: name and supported_version are needed for the launcher. */
export function checkDescriptor(src: string | null): Issue[] {
  if (src === null) return [{ level: "error", file: "descriptor.mod", message: "The mod has no descriptor.mod, so the launcher cannot list it." }];
  const out: Issue[] = [];
  if (!/^\s*name\s*=/m.test(src)) out.push({ level: "error", file: "descriptor.mod", message: "descriptor.mod has no name." });
  if (!/^\s*supported_version\s*=/m.test(src)) out.push({ level: "warning", file: "descriptor.mod", message: "descriptor.mod has no supported_version, so the launcher shows a version warning.", hint: 'Add supported_version="1.20.*"' });
  return out;
}

/** Pictures and songs the mod's own files point to must be in the mod (or the game); `known` says whether a path exists. */
export function checkAssets(files: Map<string, string>, has: (rel: string) => boolean): Issue[] {
  const out: Issue[] = [];
  for (const [rel, src] of files) {
    if (rel.endsWith(".gfx")) {
      for (const m of src.matchAll(/texturefile\s*=\s*"([^"]+)"/gi)) {
        const t = m[1].split("\\").join("/");
        if (!has(t)) out.push({ level: "error", file: rel, line: lineAt(src, m.index ?? 0), message: `Picture ${t} is not in the mod or the game, so the game shows a blank.`, hint: "Pick the picture again in its editor, or add the file." });
      }
    } else if (/^music\/.*\.asset$/i.test(rel)) {
      for (const m of src.matchAll(/\bfile\s*=\s*"([^"]+)"/gi)) {
        const t = m[1].split("\\").join("/");
        if (!has(t)) out.push({ level: "error", file: rel, line: lineAt(src, m.index ?? 0), message: `Song ${m[1]} is missing, so that track will not play.`, hint: "Open Music & radio and add the song again." });
      }
    }
  }
  return out;
}

/** Equipment, technologies and unit types must point at things that exist, and new equipment must be reachable. */
export function checkEquipmentLinks(
  mineEq: { id: string; isArchetype: boolean }[],
  techs: { file: string; id: string; equipments: string[] }[],
  unitNeeds: { file: string; unit: string; keys: string[] }[],
  gameEq: { id: string; isArchetype: boolean }[],
): Issue[] {
  const out: Issue[] = [];
  const all = new Set([...mineEq, ...gameEq].map((e) => e.id));
  const archetypes = new Set([...mineEq, ...gameEq].filter((e) => e.isArchetype).map((e) => e.id));
  for (const t of techs) for (const id of t.equipments) if (!all.has(id)) out.push({ level: "error", file: t.file, message: `${t.id} unlocks equipment ${id}, which does not exist.`, hint: "Pick equipment from the list in the technology editor, or make it in Equipment." });
  for (const u of unitNeeds) for (const k of u.keys) if (!archetypes.has(k) && !all.has(k)) out.push({ level: "error", file: u.file, message: `Unit ${u.unit} needs ${k}, which is not equipment.`, hint: "Give it equipment from the Equipment page." });
  const unlocked = new Set(techs.flatMap((t) => t.equipments));
  const used = new Set(unitNeeds.flatMap((u) => u.keys));
  for (const e of mineEq) {
    if (e.isArchetype) continue;
    if (!unlocked.has(e.id) && !used.has(e.id)) out.push({ level: "warning", file: "common/units/equipment/kaiserwerk_equipment.txt", message: `${e.id} is not unlocked by any technology in your mod, so players cannot get it.`, hint: "Open Equipment and unlock it with a technology." });
  }
  const mineArch = mineEq.filter((e) => e.isArchetype);
  for (const a of mineArch) if (!used.has(a.id)) out.push({ level: "warning", file: "common/units/equipment/kaiserwerk_equipment.txt", message: `No unit type uses ${a.id}, so nothing is built from it.`, hint: "Give it to a unit type in Equipment." });
  return out;
}
