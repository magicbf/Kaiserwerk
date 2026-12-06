// Division templates and unit types. Templates live in the order-of-battle files (history/units/<name>.txt);
// unit types (battalions) in common/units/*.txt. Edits go into the mod's own copy of the file, in place.
import { parseSpans, type SNode, type SVal } from "./edit.ts";

type SBlock = Extract<SVal, { kind: "block" }>;

export interface Slot { unit: string; x: number; y: number }
export interface Template {
  name: string;
  namesGroup: string;
  regiments: Slot[];
  support: Slot[];
  /** every other line of the template (priority, locked, ...), kept as written */
  extra: string;
}

const unq = (s: string) => s.replace(/^"|"$/g, "");
const lineStart = (src: string, pos: number) => src.lastIndexOf("\n", pos - 1) + 1;
const SCALAR = (b: SBlock, k: string) => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === k && e.value.kind === "scalar");
  return n && n.value.kind === "scalar" ? unq(n.value.text) : undefined;
};
const num = (v: string | undefined, d = 0) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

function slots(b: SBlock | undefined): Slot[] {
  if (!b) return [];
  const out: Slot[] = [];
  for (const e of b.entries) {
    if (!e.key || e.value.kind !== "block") continue;
    out.push({ unit: e.key, x: num(SCALAR(e.value, "x")), y: num(SCALAR(e.value, "y")) });
  }
  return out;
}
const blockOf = (b: SBlock, k: string): SBlock | undefined => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === k && e.value.kind === "block");
  return n && n.value.kind === "block" ? n.value : undefined;
};

interface Found { t: Template; node: SNode }
function find(src: string): Found[] {
  const out: Found[] = [];
  for (const n of parseSpans(src).entries) {
    if (n.key?.toLowerCase() !== "division_template" || n.value.kind !== "block") continue;
    const b = n.value;
    const skip = new Set(["name", "regiments", "support", "division_names_group"]);
    const extra = b.entries
      .filter((e) => !(e.key && skip.has(e.key.toLowerCase())))
      .map((e) => src.slice(lineStart(src, e.s), e.e).replace(/^[ \t]+/, ""))
      .join("\n");
    out.push({ node: n, t: { name: SCALAR(b, "name") ?? "", namesGroup: SCALAR(b, "division_names_group") ?? "", regiments: slots(blockOf(b, "regiments")), support: slots(blockOf(b, "support")), extra } });
  }
  return out;
}

export const parseTemplates = (src: string): Template[] => find(src).map((f) => f.t);

export function writeTemplate(t: Template): string {
  const grid = (s: Slot[]) => s.map((x) => `\t\t${x.unit} = { x = ${x.x} y = ${x.y} }`).join("\n");
  const lines = ["division_template = {", `\tname = "${t.name.replace(/"/g, "'")}"`];
  if (t.namesGroup) lines.push("", `\tdivision_names_group = ${t.namesGroup}`);
  lines.push("", "\tregiments = {", grid(t.regiments), "\t}", "", "\tsupport = {", grid(t.support), "\t}");
  if (t.extra.trim()) lines.push("", ...t.extra.trim().split("\n").map((l) => `\t${l}`));
  lines.push("}");
  return lines.join("\n").replace(/\{\n\n?\t\}/g, "{\n\t}");
}

/** Replace the template called `oldName`, or add it at the end of the file. */
export function upsertTemplate(src: string, t: Template, oldName?: string): string {
  const hit = find(src).find((f) => f.t.name === (oldName ?? t.name));
  const text = writeTemplate(t);
  if (!hit) return `${src.replace(/\s*$/, "")}${src.trim() ? "\n\n" : ""}${text}\n`;
  const s = lineStart(src, hit.node.s);
  return src.slice(0, s) + text + src.slice(hit.node.e);
}

export function removeTemplate(src: string, name: string): string {
  const hit = find(src).find((f) => f.t.name === name);
  if (!hit) return src;
  const s = lineStart(src, hit.node.s);
  let e = hit.node.e;
  while (e < src.length && /[ \t\r]/.test(src[e])) e++;
  if (src[e] === "\n") e++;
  while (/^\r?\n/.test(src.slice(e)) && /\n\s*$/.test(src.slice(0, s))) e += src.slice(e).startsWith("\r") ? 2 : 1;
  return src.slice(0, s) + src.slice(e);
}

/** How many divisions in this file are made from the template. */
export const templateRefs = (src: string, name: string): number => {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...src.matchAll(new RegExp(String.raw`division_template\s*=\s*"${esc}"`, "g"))].length;
};

export interface SubUnit {
  id: string;
  abbreviation: string;
  group: string;
  mapIcon: string;
  support: boolean;
  combatWidth: number;
  manpower: number;
  maxOrg: number;
  maxStrength: number;
  need: Record<string, number>;
  /** text of the whole definition, used to copy it */
  raw: string;
}

export function parseSubUnits(src: string): SubUnit[] {
  const out: SubUnit[] = [];
  const root = parseSpans(src).entries.find((e) => e.key?.toLowerCase() === "sub_units" && e.value.kind === "block");
  if (!root || root.value.kind !== "block") return out;
  for (const e of root.value.entries) {
    if (!e.key || e.value.kind !== "block") continue;
    const b = e.value;
    const type = blockOf(b, "type");
    const need: Record<string, number> = {};
    for (const n of blockOf(b, "need")?.entries ?? []) if (n.key && n.value.kind === "scalar") need[n.key] = num(n.value.text);
    out.push({
      id: e.key,
      abbreviation: SCALAR(b, "abbreviation") ?? e.key.slice(0, 3).toUpperCase(),
      group: SCALAR(b, "group") ?? "",
      mapIcon: SCALAR(b, "map_icon_category") ?? "",
      support: !!type?.entries.some((t) => t.value.kind === "scalar" && t.key === null && t.value.text === "support") || false,
      combatWidth: num(SCALAR(b, "combat_width")),
      manpower: num(SCALAR(b, "manpower")),
      maxOrg: num(SCALAR(b, "max_organisation")),
      maxStrength: num(SCALAR(b, "max_strength")),
      need,
      raw: src.slice(lineStart(src, e.s), e.e),
    });
  }
  return out;
}

export interface Stats { manpower: number; width: number; org: number; battalions: number; support: number; need: Record<string, number>; cols: number; rows: number }

/** Totals shown while editing. Organisation is a plain average of the battalions, so treat it as an estimate. */
export function templateStats(t: Template, units: Map<string, SubUnit>): Stats {
  const all = [...t.regiments, ...t.support];
  const need: Record<string, number> = {};
  let manpower = 0;
  for (const s of all) {
    const u = units.get(s.unit);
    if (!u) continue;
    manpower += u.manpower;
    for (const [k, v] of Object.entries(u.need)) need[k] = (need[k] ?? 0) + v;
  }
  const front = t.regiments.map((s) => units.get(s.unit)).filter((u): u is SubUnit => !!u);
  return {
    manpower,
    width: front.reduce((n, u) => n + u.combatWidth, 0),
    org: front.length ? Math.round((front.reduce((n, u) => n + u.maxOrg, 0) / front.length) * 10) / 10 : 0,
    battalions: t.regiments.length,
    support: t.support.length,
    need,
    cols: t.regiments.length ? Math.max(...t.regiments.map((s) => s.x)) + 1 : 0,
    rows: t.regiments.length ? Math.max(...t.regiments.map((s) => s.y)) + 1 : 0,
  };
}

/** The order-of-battle names a country's history file loads (set_oob). */
export const oobNames = (history: string): string[] => [...new Set([...history.matchAll(/\bset_oob\s*=\s*"?([A-Za-z0-9_\-]+)"?/g)].map((m) => m[1]))];
