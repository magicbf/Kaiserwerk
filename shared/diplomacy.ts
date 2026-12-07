// Diplomacy and AI at the start of a date: factions, guarantees, treaties, wars and what the AI wants.
// Everything is kept as a model and written into dated blocks of each acting country's history file.
import { setManaged } from "./managed.ts";

export const DIPLOMACY_FILE = "kaiserwerk/diplomacy.json";
export const DIPLOMACY_LOC = "localisation/english/replace/kaiserwerk_diplomacy_l_english.yml";
const SECTION = "diplomacy";

export interface Faction { id: string; name: string; date: string; leader: string; members: string[] }
export type RelationKind = "guarantee" | "military_access" | "non_aggression_pact" | "puppet";
export const RELATIONS: { id: RelationKind; label: string; verb: string }[] = [
  { id: "guarantee", label: "Guarantee independence", verb: "guarantees" },
  { id: "military_access", label: "Military access", verb: "gives military access to" },
  { id: "non_aggression_pact", label: "Non-aggression pact", verb: "has a non-aggression pact with" },
  { id: "puppet", label: "Puppet", verb: "is the overlord of" },
];
export interface Relation { date: string; from: string; to: string; kind: RelationKind }
export interface War { date: string; attacker: string; defender: string; goal: string }
export const AI_KINDS: { id: string; label: string; help: string }[] = [
  { id: "conquer", label: "Wants to conquer", help: "Plans a war against the target" },
  { id: "antagonize", label: "Antagonises", help: "Worsens relations, may lead to war" },
  { id: "contain", label: "Wants to contain", help: "Works against the target's growth" },
  { id: "befriend", label: "Befriends", help: "Improves relations" },
  { id: "alliance", label: "Wants an alliance with", help: "Tries to join the same faction" },
  { id: "protect", label: "Protects", help: "Guarantees and defends" },
  { id: "support", label: "Supports", help: "Sends volunteers and equipment" },
  { id: "ignore", label: "Ignores", help: "Will not act against the target" },
  { id: "dont_join_wars_with", label: "Stays out of wars with", help: "Will not join wars against the target" },
];
export interface AiPlan { date: string; tag: string; kind: string; target: string; value: number }
export interface Diplomacy { factions: Faction[]; relations: Relation[]; wars: War[]; ai: AiPlan[] }
export const emptyDiplomacy = (): Diplomacy => ({ factions: [], relations: [], wars: [], ai: [] });
export const factionKey = (id: string) => `KW_FACTION_${id.toUpperCase()}`;

export function parseDiplomacy(src: string | null): Diplomacy {
  if (!src) return emptyDiplomacy();
  try {
    const j = JSON.parse(src) as Partial<Diplomacy>;
    return { factions: j.factions ?? [], relations: j.relations ?? [], wars: j.wars ?? [], ai: j.ai ?? [] };
  } catch {
    return emptyDiplomacy();
  }
}

/** Per country and date: the script lines to put into the dated block. */
export function diplomacyLines(d: Diplomacy): Map<string, Map<string, string[]>> {
  const out = new Map<string, Map<string, string[]>>();
  const add = (tag: string, date: string, line: string) => {
    if (!tag || !date) return;
    const m = out.get(tag) ?? new Map<string, string[]>();
    m.set(date, [...(m.get(date) ?? []), line]);
    out.set(tag, m);
  };
  for (const f of d.factions) {
    if (!f.leader) continue;
    add(f.leader, f.date, `create_faction = ${factionKey(f.id)}`);
    for (const m of f.members.filter((x) => x && x !== f.leader)) add(f.leader, f.date, `add_to_faction = ${m}`);
  }
  for (const r of d.relations) {
    if (!r.from || !r.to) continue;
    if (r.kind === "guarantee") add(r.from, r.date, `give_guarantee = ${r.to}`);
    else if (r.kind === "military_access") add(r.from, r.date, `give_military_access = ${r.to}`);
    else if (r.kind === "puppet") add(r.from, r.date, `puppet = ${r.to}`);
    else add(r.from, r.date, `diplomatic_relation = { country = ${r.to} relation = non_aggression_pact active = yes }`);
  }
  for (const w of d.wars) if (w.attacker && w.defender) add(w.attacker, w.date, `declare_war_on = { target = ${w.defender} type = ${w.goal || "annex_everything"} }`);
  for (const a of d.ai) if (a.tag && a.target) add(a.tag, a.date, `add_ai_strategy = { type = ${a.kind} id = "${a.target}" value = ${Math.round(a.value)} }`);
  return out;
}

/** Everything (country, date) the model touches, so a removed entry can be cleared from its history file. */
export const touched = (d: Diplomacy): [string, string][] => {
  const o: [string, string][] = [];
  for (const [tag, m] of diplomacyLines(d)) for (const date of m.keys()) o.push([tag, date]);
  return o;
};

export function historyWithDiplomacy(src: string, tag: string, date: string, d: Diplomacy): string {
  const lines = diplomacyLines(d).get(tag)?.get(date) ?? [];
  return setManaged(src, [date], SECTION, lines.join("\n"));
}
