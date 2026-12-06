// Military industrial organisations: a company that gives bonuses to one kind of equipment, with a tree of traits.
// Read into plain fields (bonus blocks stay as script text for the bonus editor), written back in one generated file.
import { parseSpans, type SNode } from "./edit.ts";

export const MIO_FILE = "common/military_industrial_organization/organizations/kaiserwerk_organizations.txt";

export interface Trait {
  token: string;
  /** loc key; empty = the game's default, <organisation>_<token> */
  name: string;
  icon: string;
  x: number;
  y: number;
  /** position is measured from this trait; empty = from the top left of the tree */
  rel: string;
  parents: string[];
  parentMode: "any" | "all";
  equipment: string;
  production: string;
  organization: string;
  special: boolean;
  extra: string;
}
export interface Mio {
  id: string;
  include: string;
  icon: string;
  allowed: string;
  available: string;
  visible: string;
  equipmentTypes: string[];
  researchCategories: string[];
  initial: { equipment: string; production: string; organization: string; extra: string } | null;
  traits: Trait[];
  extra: string;
}

const scalar = (n: SNode | undefined) => (n && n.value.kind === "scalar" ? n.value.text.replace(/^"|"$/g, "") : "");
const startOfLine = (src: string, i: number) => src.lastIndexOf(String.fromCharCode(10), i - 1) + 1;
function dedent(t: string) {
  const lines = t.replace(/\r/g, "").split(String.fromCharCode(10));
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length));
  return lines.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)).join(String.fromCharCode(10)).trim();
}
const inner = (src: string, n: SNode | undefined) => (n && n.value.kind === "block" ? dedent(src.slice(n.value.open + 1, n.value.close)) : "");
const items = (n: SNode | undefined) => (n && n.value.kind === "block" ? n.value.entries.filter((x) => !x.key && x.value.kind === "scalar").map((x) => (x.value as { text: string }).text) : []);
const raw = (src: string, n: SNode) => dedent(src.slice(startOfLine(src, n.s), n.e));

const TRAIT_KNOWN = new Set(["token", "name", "icon", "position", "relative_position_id", "any_parent", "all_parents", "equipment_bonus", "production_bonus", "organization_modifier", "special_trait_background"]);
const ORG_KNOWN = new Set(["include", "icon", "allowed", "available", "visible", "equipment_type", "research_categories", "initial_trait", "trait"]);

function readTrait(src: string, b: SNode[]): Trait {
  const get = (k: string) => b.find((x) => x.key === k);
  const pos = get("position");
  const px = pos?.value.kind === "block" ? Number(scalar(pos.value.entries.find((e) => e.key === "x"))) || 0 : 0;
  const py = pos?.value.kind === "block" ? Number(scalar(pos.value.entries.find((e) => e.key === "y"))) || 0 : 0;
  const all = get("all_parents"), any = get("any_parent");
  return {
    token: scalar(get("token")), name: scalar(get("name")), icon: scalar(get("icon")), x: px, y: py, rel: scalar(get("relative_position_id")),
    parents: items(all ?? any), parentMode: all ? "all" : "any",
    equipment: inner(src, get("equipment_bonus")), production: inner(src, get("production_bonus")), organization: inner(src, get("organization_modifier")),
    special: scalar(get("special_trait_background")) === "yes",
    extra: b.filter((x) => !(x.key && TRAIT_KNOWN.has(x.key))).map((x) => raw(src, x)).join(String.fromCharCode(10)),
  };
}

export function parseMios(src: string): Mio[] {
  const out: Mio[] = [];
  for (const e of parseSpans(src).entries) {
    if (!e.key || e.value.kind !== "block") continue;
    const kids = e.value.entries;
    const get = (k: string) => kids.find((x) => x.key === k);
    const init = get("initial_trait");
    out.push({
      id: e.key, include: scalar(get("include")), icon: scalar(get("icon")), allowed: inner(src, get("allowed")), available: inner(src, get("available")), visible: inner(src, get("visible")),
      equipmentTypes: items(get("equipment_type")), researchCategories: items(get("research_categories")),
      initial: init && init.value.kind === "block" ? (() => {
        const t = readTrait(src, init.value.entries);
        return { equipment: t.equipment, production: t.production, organization: t.organization, extra: init.value.entries.filter((x) => !(x.key && TRAIT_KNOWN.has(x.key))).map((x) => raw(src, x)).join(String.fromCharCode(10)) };
      })() : null,
      traits: kids.filter((x) => x.key === "trait" && x.value.kind === "block").map((x) => readTrait(src, (x.value as { entries: SNode[] }).entries)),
      extra: kids.filter((x) => !(x.key && ORG_KNOWN.has(x.key))).map((x) => raw(src, x)).join(String.fromCharCode(10)),
    });
  }
  return out;
}

const NL = String.fromCharCode(10);
const ind = (n: string, t: string) => t.trim().split(NL).map((l) => `${n}${l}`).join(NL);
const blk = (n: string, key: string, t: string) => (t.trim() ? `${n}${key} = {${NL}${ind(n + "\t", t)}${NL}${n}}` : "");
const push = (L: string[], s: string) => { if (s) L.push(s); };

function writeTrait(t: Trait, id: string): string {
  const L = ["\ttrait = {", `\t\ttoken = ${t.token}`];
  if (t.name) L.push(`\t\tname = ${t.name}`);
  if (t.icon) L.push(`\t\ticon = ${t.icon}`);
  if (t.special) L.push("\t\tspecial_trait_background = yes");
  push(L, blk("\t\t", "equipment_bonus", t.equipment));
  push(L, blk("\t\t", "production_bonus", t.production));
  push(L, blk("\t\t", "organization_modifier", t.organization));
  if (t.parents.length) L.push(`\t\t${t.parentMode === "all" ? "all_parents" : "any_parent"} = { ${t.parents.join(" ")} }`);
  if (t.rel) L.push(`\t\trelative_position_id = ${t.rel}`);
  L.push(`\t\tposition = { x = ${t.x} y = ${t.y} }`);
  if (t.extra.trim()) L.push(ind("\t\t", t.extra));
  L.push("\t}");
  void id;
  return L.join(NL);
}

export function writeMios(list: Mio[]): string {
  const body = list.map((m) => {
    const L = [`${m.id} = {`];
    if (m.include) L.push(`\tinclude = ${m.include}`);
    if (m.icon) L.push(`\ticon = ${m.icon}`);
    push(L, blk("\t", "allowed", m.allowed || "always = yes"));
    push(L, blk("\t", "available", m.available));
    push(L, blk("\t", "visible", m.visible));
    if (m.equipmentTypes.length) L.push(`\tequipment_type = { ${m.equipmentTypes.join(" ")} }`);
    if (m.researchCategories.length) L.push(`\tresearch_categories = { ${m.researchCategories.join(" ")} }`);
    if (m.extra.trim()) L.push(ind("\t", m.extra));
    if (m.initial) {
      const I = ["\tinitial_trait = {"];
      push(I, blk("\t\t", "equipment_bonus", m.initial.equipment));
      push(I, blk("\t\t", "production_bonus", m.initial.production));
      push(I, blk("\t\t", "organization_modifier", m.initial.organization));
      if (m.initial.extra.trim()) I.push(ind("\t\t", m.initial.extra));
      I.push("\t}");
      L.push(I.join(NL));
    }
    for (const t of m.traits) L.push(writeTrait(t, m.id));
    L.push("}");
    return L.join(NL);
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.${NL}${body.join(NL + NL)}${NL}`;
}

/** Where each trait sits in the tree (columns and rows from the top left), following relative_position_id chains. */
export function placeTraits(traits: Trait[]): Map<string, { x: number; y: number }> {
  const by = new Map(traits.map((t) => [t.token, t]));
  const out = new Map<string, { x: number; y: number }>();
  const at = (t: Trait, depth = 0): { x: number; y: number } => {
    const done = out.get(t.token);
    if (done) return done;
    const base = t.rel && by.has(t.rel) && depth < 40 ? at(by.get(t.rel)!, depth + 1) : { x: 0, y: 0 };
    const p = { x: base.x + t.x, y: base.y + t.y };
    out.set(t.token, p);
    return p;
  };
  traits.forEach((t) => at(t));
  return out;
}

/** Add a trait at a spot in the tree, measured from its first parent if it has one. */
export function addTraitAt(m: Mio, token: string, x: number, y: number, parents: string[]): Trait[] {
  const places = placeTraits(m.traits);
  const rel = parents[0] && places.has(parents[0]) ? parents[0] : "";
  const base = rel ? places.get(rel)! : { x: 0, y: 0 };
  return [...m.traits, { token, name: "", icon: "GFX_generic_mio_trait_icon_efficiency_gain", x: x - base.x, y: y - base.y, rel, parents, parentMode: "any", equipment: "", production: "", organization: "", special: false, extra: "" }];
}

/** Drop a trait; traits that hung off it are re-anchored so they keep their place. */
export function removeTrait(m: Mio, token: string): Trait[] {
  const places = placeTraits(m.traits);
  return m.traits.filter((t) => t.token !== token).map((t) => {
    const keepsParent = t.parents.filter((x) => x !== token);
    if (t.rel !== token) return { ...t, parents: keepsParent };
    const p = places.get(t.token)!;
    return { ...t, parents: keepsParent, rel: "", x: p.x, y: p.y };
  });
}

export function upsertMio(list: Mio[], m: Mio): Mio[] {
  const i = list.findIndex((x) => x.id === m.id);
  return i >= 0 ? list.map((x, k) => (k === i ? m : x)) : [...list, m];
}

export const blankMio = (id: string, include = ""): Mio => ({ id, include, icon: "", allowed: "always = yes", available: "", visible: "", equipmentTypes: [], researchCategories: [], initial: { equipment: "", production: "", organization: "", extra: "" }, traits: [], extra: "" });
