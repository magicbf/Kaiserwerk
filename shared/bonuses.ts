// A technology's bonuses as rows instead of script text: plain "key = number" lines, and unit groups such as
// category_light_infantry = { soft_attack = 0.05 }. Anything else (unlocks, effects, odd blocks) stays as text.
import { parseSpans } from "./edit.ts";

export type Val = number | boolean;
export interface Row { key: string; value: Val }
export interface Group { name: string; rows: Row[] }
export interface Bonuses { rows: Row[]; groups: Group[]; rest: string }

const NUM = /^-?\d+(\.\d+)?$/;
const toVal = (t: string): Val | null => (t === "yes" ? true : t === "no" ? false : NUM.test(t) ? Number(t) : null);
const fmt = (v: Val) => (typeof v === "boolean" ? (v ? "yes" : "no") : String(Math.round(v * 1e6) / 1e6));
const SPECIAL = /^(on_research_complete|enable_|allow|path|dependencies|categories|xp_research_bonus|ai_|sub_technologies)/i;

export function splitBonuses(text: string): Bonuses {
  const out: Bonuses = { rows: [], groups: [], rest: "" };
  if (!text.trim()) return out;
  const src = `w = {\n${text}\n}`;
  const node = parseSpans(src).entries[0];
  if (!node || node.value.kind !== "block") return { rows: [], groups: [], rest: text };
  const keep: string[] = [];
  for (const e of node.value.entries) {
    const chunk = src.slice(e.s, e.e);
    if (e.key && e.op === "=" && !SPECIAL.test(e.key)) {
      if (e.value.kind === "scalar") {
        const v = toVal(e.value.text);
        if (v !== null) { out.rows.push({ key: e.key, value: v }); continue; }
      } else if (!e.value.tag) {
        const inner: Row[] = [];
        let ok = e.value.entries.length > 0;
        for (const i of e.value.entries) {
          const v = i.key && i.op === "=" && i.value.kind === "scalar" ? toVal(i.value.text) : null;
          if (v === null) { ok = false; break; }
          inner.push({ key: i.key!, value: v });
        }
        if (ok) { out.groups.push({ name: e.key, rows: inner }); continue; }
      }
    }
    keep.push(chunk);
  }
  out.rest = keep.join("\n");
  return out;
}

export function joinBonuses(b: Bonuses): string {
  const lines: string[] = [];
  for (const r of b.rows) lines.push(`${r.key} = ${fmt(r.value)}`);
  for (const g of b.groups) {
    lines.push(`${g.name} = {`);
    for (const r of g.rows) lines.push(`\t${r.key} = ${fmt(r.value)}`);
    lines.push("}");
  }
  if (b.rest.trim()) lines.push(b.rest.trim());
  return lines.join("\n");
}

/** Unit stats the game accepts inside a category block. */
export const UNIT_STATS = [
  "soft_attack", "hard_attack", "defense", "breakthrough", "armor_value", "piercing", "air_attack", "max_organisation",
  "max_organization", "maximum_speed", "reliability", "recon", "suppression", "supply_consumption", "weight", "casualty_trickleback",
  "hardness", "default_morale", "build_cost_ic", "training_time", "max_strength", "entrenchment", "initiative", "fuel_consumption",
];
export const UNIT_CATEGORIES = [
  "category_all_infantry", "category_infantry", "category_light_infantry", "category_mountaineers", "category_marines", "category_paratroopers",
  "category_cavalry", "category_motorized", "category_mechanized", "category_armor", "category_light_armor", "category_medium_armor",
  "category_heavy_armor", "category_artillery", "category_anti_tank", "category_anti_air", "category_special_forces", "category_engineer",
  "category_all_armor", "category_all_artillery", "category_support",
];
