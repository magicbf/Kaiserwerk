// Equipment (rifles, tanks, planes, ships): read the game's definitions, copy one into a new line of the mod's own,
// and change its numbers in place. A "line" is an archetype plus variants that point to it, like the game's own files.
import { find, parseSpans, setValue, type SNode } from "./edit.ts";

export const EQUIPMENT_FILE = "common/units/equipment/kaiserwerk_equipment.txt";

export interface EqEntry {
  id: string;
  archetype: string;
  parent: string;
  isArchetype: boolean;
  type: string;
  year: number;
  picture: string;
  stats: Record<string, number>;
  resources: Record<string, number>;
  /** the whole definition as written, `id = { ... }` */
  text: string;
}

export interface StatDef { key: string; label: string; group: string; step: number }
export const EQ_STATS: StatDef[] = [
  { key: "soft_attack", label: "Soft attack", group: "Attack", step: 0.5 },
  { key: "hard_attack", label: "Hard attack", group: "Attack", step: 0.5 },
  { key: "ap_attack", label: "Piercing", group: "Attack", step: 1 },
  { key: "air_attack", label: "Air attack", group: "Attack", step: 1 },
  { key: "defense", label: "Defense", group: "Defence", step: 1 },
  { key: "breakthrough", label: "Breakthrough", group: "Defence", step: 1 },
  { key: "armor_value", label: "Armor", group: "Defence", step: 1 },
  { key: "hardness", label: "Hardness", group: "Defence", step: 0.05 },
  { key: "reliability", label: "Reliability", group: "Other", step: 0.05 },
  { key: "maximum_speed", label: "Speed", group: "Other", step: 0.5 },
  { key: "build_cost_ic", label: "Factory cost", group: "Other", step: 0.5 },
  { key: "fuel_consumption", label: "Fuel use", group: "Other", step: 0.1 },
  { key: "lend_lease_cost", label: "Lend-lease cost", group: "Other", step: 1 },
];
export const EQ_RESOURCES = ["steel", "tungsten", "chromium", "aluminium", "rubber", "oil"];

const num = (n: SNode | undefined) => (n && n.value.kind === "scalar" && Number.isFinite(Number(n.value.text)) ? Number(n.value.text) : undefined);
const str = (n: SNode | undefined) => (n && n.value.kind === "scalar" ? n.value.text.replace(/^"|"$/g, "") : "");

export function parseEquipment(src: string): EqEntry[] {
  const root = parseSpans(src);
  const eq = find(root, ["equipments"]);
  if (!eq || eq.value.kind !== "block") return [];
  const out: EqEntry[] = [];
  for (const e of eq.value.entries) {
    if (!e.key || e.value.kind !== "block") continue;
    const kids = e.value.entries;
    const get = (k: string) => kids.find((x) => x.key === k);
    const stats: Record<string, number> = {};
    for (const d of EQ_STATS) {
      const v = num(get(d.key));
      if (v !== undefined) stats[d.key] = v;
    }
    const resources: Record<string, number> = {};
    const rb = get("resources");
    if (rb?.value.kind === "block") for (const r of rb.value.entries) if (r.key && num(r) !== undefined) resources[r.key] = num(r)!;
    out.push({
      id: e.key, archetype: str(get("archetype")), parent: str(get("parent")), isArchetype: str(get("is_archetype")) === "yes",
      type: str(get("type")), year: num(get("year")) ?? 0, picture: str(get("picture")), stats, resources, text: src.slice(e.s, e.e),
    });
  }
  return out;
}

const rename = (text: string, id: string) => text.replace(/^(\s*)[A-Za-z0-9_.\-]+(\s*=\s*\{)/, `$1${id}$2`);

/** An archetype copied under a new name, plus a first variant that carries the chosen numbers. */
export function newLine(archetype: EqEntry, variant: EqEntry | null, id: string, year?: number): string {
  const lines = rename(archetype.text, id).replace(/\r/g, "").split("\n");
  const ws = (l: string) => /^[ \t]*/.exec(l)![0].length;
  const rest = lines.slice(1).filter((l) => l.trim());
  const cut = rest.length ? Math.min(...rest.map(ws)) : 0;
  const tidy = [lines[0], ...lines.slice(1).map((l) => l.slice(Math.min(cut, ws(l))))].map((l) => (l.trim() ? "\t" + l : "")).join("\n");
  let wrapped = `equipments = {\n${tidy}\n}`;
  wrapped = setValue(wrapped, ["equipments", id, "is_archetype"], "yes");
  wrapped = setValue(wrapped, ["equipments", id, "is_buildable"], "no");
  const body = wrapped.split("\n").slice(1, -1).join("\n");
  const y = year ?? variant?.year ?? archetype.year ?? 1936;
  const stats = { ...(variant && !variant.isArchetype ? variant.stats : {}) };
  const L = [`\t${id}_1 = {`, `\t\tyear = ${y}`, `\t\tarchetype = ${id}`, "\t\tpriority = 10", "\t\tvisual_level = 1", "\t\tactive = yes"];
  for (const [k, v] of Object.entries(stats)) L.push(`\t\t${k} = ${v}`);
  const res = variant && !variant.isArchetype ? variant.resources : {};
  if (Object.keys(res).length) L.push("\t\tresources = {", ...Object.entries(res).map(([k, v]) => `\t\t\t${k} = ${v}`), "\t\t}");
  L.push("\t}");
  return `${body}\n\n${L.join("\n")}\n`;
}

/** A better version of a variant: next number, a later year, the same numbers to start from. */
export function nextVariant(line: EqEntry[], from: EqEntry): string {
  const base = from.archetype || from.id;
  const n = line.filter((x) => x.archetype === base).length + 1;
  const id = `${base}_${n}`;
  const L = [`\t${id} = {`, `\t\tyear = ${from.year + 3}`, `\t\tarchetype = ${base}`, `\t\tparent = ${from.id}`, "\t\tpriority = 10", `\t\tvisual_level = ${n}`, "\t\tactive = yes"];
  for (const [k, v] of Object.entries(from.stats)) L.push(`\t\t${k} = ${v}`);
  L.push("\t}");
  return L.join("\n") + "\n";
}

export function appendBlock(src: string, block: string): string {
  const head = "# Written by Kaiserwerk.\nequipments = {\n";
  if (!/equipments\s*=\s*\{/.test(src)) return `${head}${block}}\n`;
  const i = src.lastIndexOf("}");
  return `${src.slice(0, i).replace(/\s*$/, "\n")}\n${block}}\n`;
}

export function setStat(src: string, id: string, key: string, value: number): string {
  return setValue(src, ["equipments", id, key], value);
}
export function setResource(src: string, id: string, key: string, value: number): string {
  return setValue(src, ["equipments", id, "resources", key], value);
}

export function removeEquipment(src: string, ids: string[]): string {
  let out = src;
  for (const id of ids) {
    const n = find(parseSpans(out), ["equipments", id]);
    if (n) out = out.slice(0, n.s).replace(/[ \t]*$/, "") + out.slice(n.e).replace(/^[ \t]*\r?\n/, "");
  }
  return out;
}

/** What groups the game puts equipment in, for the list. */
export function kindOf(e: EqEntry, all: Map<string, EqEntry>): string {
  const a = e.isArchetype ? e : all.get(e.archetype) ?? e;
  return a.type || "other";
}
