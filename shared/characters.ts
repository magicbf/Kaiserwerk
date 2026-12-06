// Characters (leaders, generals, admirals, advisors): read the game's files, and write the mod's own as one
// file per country that this app generates completely, so reading it back always gives the same model.
import { getBlock, getNum, getStr, isBlock, items, parse, type Block } from "./script.ts";

export type Gender = "male" | "female" | "undefined";
export type ArmyKind = "corps_commander" | "field_marshal";

export interface CharLeader { ideology: string; traits: string[]; expire: string }
export interface CharArmy { kind: ArmyKind; skill: number; attack: number; defense: number; planning: number; logistics: number; traits: string[] }
export interface CharNavy { skill: number; attack: number; defense: number; maneuvering: number; coordination: number; traits: string[] }
export interface CharAdvisor { slot: string; cost: number; traits: string[] }

export interface Character {
  id: string;
  gender: Gender;
  /** large and small portrait sprite names */
  portrait: string;
  portraitSmall: string;
  leader?: CharLeader;
  army?: CharArmy;
  navy?: CharNavy;
  advisor?: CharAdvisor;
}

export const ADVISOR_SLOTS: { id: string; label: string }[] = [
  { id: "political_advisor", label: "Political advisor" },
  { id: "high_command", label: "High command" },
  { id: "army_chief", label: "Army chief" },
  { id: "navy_chief", label: "Navy chief" },
  { id: "air_chief", label: "Air chief" },
  { id: "theorist", label: "Theorist" },
];

export const charFile = (tag: string) => `common/characters/kaiserwerk_${tag}.txt`;

const num = (b: Block | undefined, k: string, d: number) => getNum(b, k) ?? d;

/** Read every character in a common/characters file (the game's or the mod's). */
export function parseCharacters(src: string): Character[] {
  const out: Character[] = [];
  const root = getBlock(parse(src), "characters");
  if (!root) return out;
  for (const e of root.entries) {
    if (!e.key || !isBlock(e.value)) continue;
    const b = e.value;
    const civ = getBlock(getBlock(b, "portraits"), "civilian");
    const c: Character = {
      id: e.key,
      gender: (getStr(b, "gender") as Gender) ?? "male",
      portrait: getStr(civ, "large") ?? "",
      portraitSmall: getStr(civ, "small") ?? "",
    };
    const lead = getBlock(b, "country_leader");
    if (lead) c.leader = { ideology: getStr(lead, "ideology") ?? "neutrality", traits: items(getBlock(lead, "traits")), expire: getStr(lead, "expire") ?? "1965.1.1.1" };
    for (const kind of ["field_marshal", "corps_commander"] as ArmyKind[]) {
      const a = getBlock(b, kind);
      if (a) c.army = { kind, skill: num(a, "skill", 1), attack: num(a, "attack_skill", 1), defense: num(a, "defense_skill", 1), planning: num(a, "planning_skill", 1), logistics: num(a, "logistics_skill", 1), traits: items(getBlock(a, "traits")) };
    }
    const n = getBlock(b, "navy_leader");
    if (n) c.navy = { skill: num(n, "skill", 1), attack: num(n, "attack_skill", 1), defense: num(n, "defense_skill", 1), maneuvering: num(n, "maneuvering_skill", 1), coordination: num(n, "coordination_skill", 1), traits: items(getBlock(n, "traits")) };
    const adv = getBlock(b, "advisor");
    if (adv) c.advisor = { slot: getStr(adv, "slot") ?? "political_advisor", cost: num(adv, "cost", 150), traits: items(getBlock(adv, "traits")) };
    out.push(c);
  }
  return out;
}

const traits = (ind: string, l: string[]) => `${ind}traits = { ${l.join(" ")} }`.replace("{  }", "{ }");

function charText(c: Character, tag: string): string {
  const L: string[] = [`\t${c.id} = {`, `\t\tname = ${c.id}`, "\t\tportraits = {", "\t\t\tcivilian = {"];
  if (c.portrait) L.push(`\t\t\t\tlarge = ${c.portrait}`);
  if (c.portraitSmall) L.push(`\t\t\t\tsmall = ${c.portraitSmall}`);
  L.push("\t\t\t}", "\t\t}");
  if (c.gender !== "male") L.push(`\t\tgender = ${c.gender}`);
  if (c.leader) L.push("\t\tcountry_leader = {", `\t\t\tideology = ${c.leader.ideology}`, traits("\t\t\t", c.leader.traits), `\t\t\texpire = "${c.leader.expire}"`, "\t\t}");
  if (c.army) {
    const a = c.army;
    L.push(`\t\t${a.kind} = {`, traits("\t\t\t", a.traits), `\t\t\tskill = ${a.skill}`, `\t\t\tattack_skill = ${a.attack}`, `\t\t\tdefense_skill = ${a.defense}`, `\t\t\tplanning_skill = ${a.planning}`, `\t\t\tlogistics_skill = ${a.logistics}`, "\t\t}");
  }
  if (c.navy) {
    const a = c.navy;
    L.push("\t\tnavy_leader = {", traits("\t\t\t", a.traits), `\t\t\tskill = ${a.skill}`, `\t\t\tattack_skill = ${a.attack}`, `\t\t\tdefense_skill = ${a.defense}`, `\t\t\tmaneuvering_skill = ${a.maneuvering}`, `\t\t\tcoordination_skill = ${a.coordination}`, "\t\t}");
  }
  if (c.advisor) {
    L.push("\t\tadvisor = {", `\t\t\tslot = ${c.advisor.slot}`, `\t\t\tidea_token = ${c.id}`, `\t\t\tallowed = { original_tag = ${tag} }`, `\t\t\tcost = ${c.advisor.cost}`, traits("\t\t\t", c.advisor.traits), "\t\t}");
  }
  L.push("\t}");
  return L.join("\n");
}

/** The whole mod file for one country's characters. */
export function writeCharacters(chars: Character[], tag: string): string {
  return `characters = {\n${chars.map((c) => charText(c, tag)).join("\n\n")}\n}\n`;
}

/** Insert or replace one character in a mod file's text. */
export function upsertCharacter(src: string, c: Character, tag: string): string {
  const all = parseCharacters(src);
  const i = all.findIndex((x) => x.id === c.id);
  if (i >= 0) all[i] = c;
  else all.push(c);
  return writeCharacters(all, tag);
}

export function removeCharacter(src: string, id: string, tag: string): string {
  return writeCharacters(parseCharacters(src).filter((c) => c.id !== id), tag);
}

/** Key a person's name makes: TAG_first_last, ascii, no clashes with `taken`. */
export function characterId(tag: string, name: string, taken: Set<string>): string {
  const base = `${tag}_${name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "person"}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
}

/** Sub-ideologies from common/ideologies: ideology group -> its types (nazism, liberalism, ...). */
export function parseIdeologies(src: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const root = getBlock(parse(src), "ideologies");
  for (const e of root?.entries ?? []) {
    if (!e.key || !isBlock(e.value)) continue;
    out.set(e.key, (getBlock(e.value, "types")?.entries ?? []).filter((t) => t.key && isBlock(t.value)).map((t) => t.key!));
  }
  return out;
}

/** Trait names from a common/country_leader or common/unit_leader file (keys two levels in). */
export function parseTraitNames(src: string): string[] {
  const out: string[] = [];
  for (const top of parse(src).entries) {
    if (!top.key || !isBlock(top.value) || top.key.startsWith("@")) continue;
    for (const t of top.value.entries) if (t.key && isBlock(t.value)) out.push(t.key);
  }
  return out;
}
