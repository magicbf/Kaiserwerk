// Technologies: reading common/technologies files and editing one technology in place.
import { addEntry, parseSpans, removeEntries, setItems, setRaw, setValue, type SNode, type SVal } from "./edit.ts";

type SBlock = Extract<SVal, { kind: "block" }>;

export interface TechFolderPos {
  name: string;
  x: number;
  y: number;
  /** y as written, e.g. @1936 */
  yRaw: string;
}

export interface TechPath {
  to: string;
  coeff: number;
}

export interface Tech {
  id: string;
  cost: number;
  startYear: number;
  folders: TechFolderPos[];
  paths: TechPath[];
  xor: string[];
  dependencies: string[];
  categories: string[];
  equipments: string[];
  subunits: string[];
  modules: string[];
  subTechs: string[];
  /** modifiers, unit stat bonuses and on_research_complete: everything not covered by a field above */
  bonuses: string;
  allow: string;
  aiWillDo: string;
  doctrine: boolean;
}

export interface TechFile {
  /** @1936 = 2 style constants, with the @ */
  vars: Record<string, number>;
  techs: Tech[];
}

/** Keys the editor shows as their own fields; every other entry is a bonus/effect. */
const KNOWN = new Set([
  "research_cost",
  "start_year",
  "folder",
  "path",
  "categories",
  "enable_equipments",
  "enable_subunits",
  "enable_equipment_modules",
  "xor",
  "dependencies",
  "allow",
  "allow_branch",
  "ai_will_do",
  "sub_technologies",
  "doctrine",
  "doctrine_name",
  "desc",
  "show_effect_as_desc",
  "is_special_project_tech",
  "special_project_specialization",
]);

const lc = (s: string | null) => (s ?? "").toLowerCase();
const scalar = (b: SBlock | undefined, key: string): string | undefined => {
  const n = b?.entries.find((e) => lc(e.key) === key);
  return n?.value.kind === "scalar" ? n.value.text : undefined;
};
const items = (n: SNode | undefined): string[] =>
  n?.value.kind === "block" ? n.value.entries.filter((e) => e.key === null && e.value.kind === "scalar").map((e) => (e.value as { text: string }).text) : [];

function lineStart(src: string, i: number): number {
  while (i > 0 && src[i - 1] !== "\n") i--;
  return i;
}

/** Remove the common indentation (tabs, or 4 spaces as one tab) and blank edge lines. */
export function dedent(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const norm = (l: string) => l.replace(/^[\t ]*/, (w) => w.replace(/ {4}/g, "\t").replace(/ /g, ""));
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => /^\t*/.exec(norm(l))![0].length));
  return lines.map((l) => norm(l).slice(Number.isFinite(ind) ? Math.min(ind, /^\t*/.exec(norm(l))![0].length) : 0)).join("\n");
}

const blockBody = (src: string, n: SNode | undefined) =>
  n && n.value.kind === "block" ? dedent(src.slice(n.value.open + 1, n.value.close)) : "";

function num(raw: string | undefined, vars: Record<string, number>, dflt: number): number {
  if (raw === undefined) return dflt;
  if (raw.startsWith("@")) return vars[raw] ?? dflt;
  const v = Number(raw);
  return Number.isFinite(v) ? v : dflt;
}

/** The technologies = { } blocks of a file (a file may have several). */
function techBlocks(src: string): SBlock[] {
  return parseSpans(src)
    .entries.filter((e) => lc(e.key) === "technologies" && e.value.kind === "block")
    .map((e) => e.value as SBlock);
}

function readTech(src: string, n: SNode, vars: Record<string, number>): Tech | null {
  if (n.value.kind !== "block" || !n.key || n.key.startsWith("@")) return null;
  const b = n.value;
  const all = (k: string) => b.entries.filter((e) => lc(e.key) === k);
  const one = (k: string) => all(k)[0];
  const folders: TechFolderPos[] = all("folder").flatMap((f) => {
    if (f.value.kind !== "block") return [];
    const pos = f.value.entries.find((e) => lc(e.key) === "position");
    const pb = pos?.value.kind === "block" ? pos.value : undefined;
    const yRaw = scalar(pb, "y") ?? "0";
    return [{ name: scalar(f.value, "name") ?? "", x: num(scalar(pb, "x"), vars, 0), y: num(yRaw, vars, 0), yRaw }];
  });
  const paths: TechPath[] = all("path").flatMap((p) => {
    if (p.value.kind !== "block") return [];
    const to = scalar(p.value, "leads_to_tech");
    return to ? [{ to, coeff: num(scalar(p.value, "research_cost_coeff"), vars, 1) }] : [];
  });
  const deps = one("dependencies");
  const bonusNodes = b.entries.filter((e) => e.key && !KNOWN.has(lc(e.key)));
  return {
    id: n.key,
    cost: num(scalar(b, "research_cost"), vars, 1),
    startYear: num(scalar(b, "start_year"), vars, 1936),
    folders,
    paths,
    xor: items(one("xor")),
    dependencies: deps?.value.kind === "block" ? deps.value.entries.map((e) => e.key ?? "").filter(Boolean) : [],
    categories: items(one("categories")),
    equipments: items(one("enable_equipments")),
    subunits: items(one("enable_subunits")),
    modules: items(one("enable_equipment_modules")),
    subTechs: items(one("sub_technologies")),
    bonuses: bonusNodes.length ? dedent(bonusNodes.map((x) => src.slice(lineStart(src, x.s), x.e)).join("\n")) : "",
    allow: blockBody(src, one("allow")),
    aiWillDo: blockBody(src, one("ai_will_do")),
    doctrine: scalar(b, "doctrine") === "yes",
  };
}

export function parseTechFile(src: string): TechFile {
  const root = parseSpans(src);
  const vars: Record<string, number> = {};
  const grab = (es: SNode[]) => {
    for (const e of es) if (e.key?.startsWith("@") && e.value.kind === "scalar") vars[e.key] = Number(e.value.text) || 0;
  };
  grab(root.entries);
  const blocks = techBlocks(src);
  for (const b of blocks) grab(b.entries);
  const techs = blocks.flatMap((b) => b.entries.map((e) => readTech(src, e, vars)).filter((t): t is Tech => !!t));
  return { vars, techs };
}

function findTechNode(src: string, id: string): SNode | undefined {
  for (const b of techBlocks(src)) {
    const n = b.entries.find((e) => e.key === id && e.value.kind === "block");
    if (n) return n;
  }
  return undefined;
}

/** Edit one technology: `fn` gets `id = { ... }` as a small document; paths inside start with the id. */
export function editTech(src: string, id: string, fn: (mini: string, key: string) => string): string {
  const n = findTechNode(src, id);
  if (!n) throw new Error(`No technology ${id} in this file`);
  return src.slice(0, n.s) + fn(src.slice(n.s, n.e), id) + src.slice(n.e);
}

export const setTechValue = (src: string, id: string, key: string, value: string | number) => editTech(src, id, (m, k) => setValue(m, [k, key], value));

/** Prefer a file constant such as @1938 when one has exactly this value. */
export function yValue(y: number, vars: Record<string, number>): string | number {
  const hit = Object.entries(vars).find(([, v]) => v === y);
  return hit ? hit[0] : y;
}

/** Move a technology inside one of its folders (adds the folder when it is not in it yet). */
export function setTechPosition(src: string, id: string, folder: string, x: number, y: number | string): string {
  return editTech(src, id, (m, k) => {
    const root = parseSpans(m);
    const tech = root.entries[0].value as SBlock;
    const f = tech.entries.find((e) => lc(e.key) === "folder" && e.value.kind === "block" && scalar(e.value, "name") === folder);
    if (!f) return addEntry(m, [k], "folder", `{\n\t\t\tname = ${folder}\n\t\t\tposition = { x = ${Math.round(x)} y = ${y} }\n\t\t}`);
    const sub = m.slice(f.s, f.e);
    const moved = setValue(setValue(sub, ["folder", "position", "x"], Math.round(x)), ["folder", "position", "y"], typeof y === "number" ? Math.round(y) : y);
    return m.slice(0, f.s) + moved + m.slice(f.e);
  });
}

export function removeTechFromFolder(src: string, id: string, folder: string): string {
  return editTech(src, id, (m, k) => removeEntries(m, [k], "folder", (n) => n.value.kind === "block" && scalar(n.value, "name") === folder));
}

/** Replace all `path = { leads_to_tech = X }` entries. */
export function setPaths(src: string, id: string, paths: TechPath[]): string {
  const block = (p: TechPath, ind: string) => `path = {\n${ind}\tleads_to_tech = ${p.to}\n${ind}\tresearch_cost_coeff = ${p.coeff}\n${ind}}`;
  return editTech(src, id, (m, k) => {
    const tech = parseSpans(m).entries[0].value as SBlock;
    const old = tech.entries.filter((e) => lc(e.key) === "path" && e.value.kind === "block");
    const oldTo = old.map((e) => scalar(e.value as SBlock, "leads_to_tech"));
    // Only appending: put the new paths right after the last existing one, so nothing else moves.
    if (old.length && oldTo.every((t, i) => paths[i]?.to === t) && paths.length > old.length) {
      const last = old[old.length - 1];
      const ind = m.slice(lineStart(m, last.s), last.s);
      const add = paths.slice(old.length).map((p) => `\n${ind}${block(p, ind)}`).join("");
      return m.slice(0, last.e) + add + m.slice(last.e);
    }
    m = removeEntries(m, [k], "path");
    for (const p of paths) m = addEntry(m, [k], null, block(p, "\t\t"));
    return m;
  });
}

/** A list block such as categories, XOR or enable_equipments; removed when empty. */
export function setTechList(src: string, id: string, key: string, list: string[]): string {
  return editTech(src, id, (m, k) => (list.length ? setItems(m, [k, key], list) : removeEntries(m, [k], key)));
}

export function setDependencies(src: string, id: string, deps: string[]): string {
  return editTech(src, id, (m, k) => (deps.length ? setRaw(m, [k, "dependencies"], `{ ${deps.map((d) => `${d} = 1`).join(" ")} }`) : removeEntries(m, [k], "dependencies")));
}

const indentBody = (body: string, ind: string) =>
  body
    .trim()
    .split(/\r?\n/)
    .map((l) => ind + l.replace(/^\s+/, (w) => w.replace(/ {4}/g, "\t")))
    .join("\n");

/** Replace a script block such as allow or ai_will_do; an empty body removes it. */
export function setTechBlock(src: string, id: string, key: string, body: string): string {
  return editTech(src, id, (m, k) => (body.trim() ? setRaw(m, [k, key], `{\n${indentBody(body, "\t\t\t")}\n\t\t}`) : removeEntries(m, [k], key)));
}

/** Replace every bonus/effect entry (anything that is not one of the fields above) with script text. */
export function setBonuses(src: string, id: string, body: string): string {
  return editTech(src, id, (m, k) => {
    const bonusNodes = () => (parseSpans(m).entries[0].value as SBlock).entries.filter((e) => e.key && !KNOWN.has(lc(e.key)));
    // Drop all but the first bonus entry (with a blank line after it, so no gaps pile up)...
    for (let ns = bonusNodes(); ns.length > (body.trim() ? 1 : 0); ns = bonusNodes()) {
      const n = ns[ns.length - 1];
      const s = lineStart(m, n.s);
      let e = n.e;
      while (e < m.length && m[e] !== "\n") e++;
      e = Math.min(m.length, e + 1);
      const blank = /^[ \t]*\r?\n/.exec(m.slice(e));
      if (blank && (s === 0 || /\n[ \t]*\r?\n$/.test(m.slice(0, s)))) e += blank[0].length;
      m = m.slice(0, s) + m.slice(e);
    }
    if (!body.trim()) return m;
    const first = bonusNodes()[0];
    // ...and write the new text where it was, or at the end of the technology.
    if (first) {
      const ls = lineStart(m, first.s);
      return m.slice(0, ls) + indentBody(body, m.slice(ls, first.s)) + m.slice(first.e);
    }
    return addEntry(m, [k], null, indentBody(body, "\t\t").replace(/^\t\t/, ""));
  });
}

export function newTechText(t: { id: string; folder: string; x: number; y: number | string; cost?: number; startYear?: number; category?: string }): string {
  return [
    "{",
    `\t\tresearch_cost = ${t.cost ?? 1.5}`,
    `\t\tstart_year = ${t.startYear ?? 1936}`,
    "\t\tfolder = {",
    `\t\t\tname = ${t.folder}`,
    `\t\t\tposition = { x = ${t.x} y = ${t.y} }`,
    "\t\t}",
    ...(t.category ? ["\t\tcategories = {", `\t\t\t${t.category}`, "\t\t}"] : []),
    "\t\tai_will_do = {",
    "\t\t\tfactor = 1",
    "\t\t}",
    "\t}",
  ].join("\n");
}

/** Add a technology to the first technologies block of a file. */
export function addTech(src: string, id: string, text: string): string {
  if (findTechNode(src, id)) throw new Error(`${id} already exists in this file`);
  const root = parseSpans(src);
  const blk = root.entries.find((e) => lc(e.key) === "technologies" && e.value.kind === "block");
  if (!blk) return `${src.replace(/\s*$/, "")}\n\ntechnologies = {\n\t${id} = ${text}\n}\n`;
  const mini = src.slice(blk.s, blk.e);
  return src.slice(0, blk.s) + addEntry(mini, ["technologies"], id, text) + src.slice(blk.e);
}

/** Remove a technology and the paths, XOR and dependencies that point at it in the same file. */
export function removeTech(src: string, id: string): string {
  const n = findTechNode(src, id);
  if (!n) return src;
  let s = n.s;
  while (s > 0 && (src[s - 1] === "\t" || src[s - 1] === " ")) s--;
  let e = n.e;
  while (e < src.length && src[e] !== "\n") e++;
  src = src.slice(0, s) + src.slice(Math.min(src.length, e + 1));
  for (const t of parseTechFile(src).techs) {
    if (t.paths.some((p) => p.to === id)) src = setPaths(src, t.id, t.paths.filter((p) => p.to !== id));
    if (t.xor.includes(id)) src = setTechList(src, t.id, "XOR", t.xor.filter((x) => x !== id));
    if (t.dependencies.includes(id)) src = setDependencies(src, t.id, t.dependencies.filter((x) => x !== id));
  }
  return src;
}

export function newTechFile(): string {
  // The same year rows the game's own files use.
  const years: [number, number][] = [[1918, 0], [1924, 1], [1936, 2], [1938, 4], [1939, 6], [1940, 8], [1941, 10], [1942, 12], [1943, 14], [1944, 16], [1945, 18], [1946, 20]];
  return ["technologies = {", "", ...years.map(([y, v]) => `\t@${y} = ${v}`), "", "}", ""].join("\n");
}

/** Folder names from common/technology_tags (technology_folders = { name = { ... } }).
 * `dlc` is a DLC the folder needs; `withoutDlc` a DLC that replaces it. */
export function parseFolders(src: string): { name: string; ledger: string; dlc: string | null; withoutDlc: string | null }[] {
  const root = parseSpans(src);
  const out: { name: string; ledger: string; dlc: string | null; withoutDlc: string | null }[] = [];
  for (const e of root.entries) {
    if (lc(e.key) !== "technology_folders" || e.value.kind !== "block") continue;
    for (const f of e.value.entries) {
      if (!f.key || f.value.kind !== "block") continue;
      const body = src.slice(f.value.open, f.value.close);
      const not = /\bnot\s*=\s*\{[^}]*has_dlc\s*=\s*"([^"]+)"/i.exec(body);
      const dlc = not ? null : (/has_dlc\s*=\s*"([^"]+)"/.exec(body)?.[1] ?? null);
      out.push({ name: f.key, ledger: scalar(f.value, "ledger") ?? "", dlc, withoutDlc: not?.[1] ?? null });
    }
  }
  return out;
}

/** Category names from technology_categories = { ... } */
export function parseCategories(src: string): string[] {
  const n = parseSpans(src).entries.find((e) => lc(e.key) === "technology_categories");
  return items(n);
}
