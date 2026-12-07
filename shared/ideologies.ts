// Ideologies: the game's four groups and their sub-ideologies (read from common/ideologies), plus the
// mod's own groups, written completely from this model. New sub-ideologies of the game's groups go into
// the mod's copy of the game's file, as one added line each.
import { addEntry, parseSpans, removeEntries, setRaw, type SVal } from "./edit.ts";
import { setLocKey } from "./stateEdit.ts";

export const VANILLA_IDEOLOGY_FILE = "common/ideologies/00_ideologies.txt";
export const IDEOLOGY_FILE = "common/ideologies/kaiserwerk_ideologies.txt";
export const IDEOLOGY_LOC = "localisation/english/replace/kaiserwerk_ideologies_l_english.yml";
export const IDEOLOGY_GFX = "interface/kaiserwerk_ideologies.gfx";

export interface IdeologyGroup {
  /** group id, e.g. kw_syndicalism */
  id: string;
  color: [number, number, number];
  /** sub-ideology ids */
  types: string[];
  canHostExile: boolean;
  canForceGovernment: boolean;
  canPuppet: boolean;
  canSendVolunteers: boolean;
  /** how much a war by this ideology raises world tension, 0 to 1 */
  warImpact: number;
}
export const newGroup = (id: string): IdeologyGroup => ({ id, color: [180, 80, 80], types: [`${id}_ideology`], canHostExile: true, canForceGovernment: true, canPuppet: true, canSendVolunteers: true, warImpact: 0.25 });

type SBlock = Extract<SVal, { kind: "block" }>;
const scalar = (b: SBlock, key: string) => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === key);
  return n?.value.kind === "scalar" ? n.value.text : undefined;
};
const yes = (v: string | undefined, d: boolean) => (v === undefined ? d : v === "yes");

/** Read the groups of any common/ideologies file. */
export function parseIdeologies(src: string): IdeologyGroup[] {
  const out: IdeologyGroup[] = [];
  const root = parseSpans(src).entries.find((e) => e.key === "ideologies" && e.value.kind === "block");
  if (!root || root.value.kind !== "block") return out;
  for (const g of root.value.entries) {
    if (!g.key || g.value.kind !== "block") continue;
    const b = g.value;
    const types = b.entries.find((e) => e.key === "types" && e.value.kind === "block");
    const col = b.entries.find((e) => e.key === "color" && e.value.kind === "block");
    const nums = col && col.value.kind === "block" ? col.value.entries.map((e) => Number((e.value as { text: string }).text)).filter((n) => Number.isFinite(n)) : [];
    const rules = b.entries.find((e) => e.key === "rules" && e.value.kind === "block");
    const r = rules && rules.value.kind === "block" ? rules.value : undefined;
    out.push({
      id: g.key,
      color: [nums[0] ?? 128, nums[1] ?? 128, nums[2] ?? 128],
      types: types && types.value.kind === "block" ? types.value.entries.filter((e) => e.key && e.value.kind === "block").map((e) => e.key as string) : [],
      canHostExile: yes(scalar(b, "can_host_government_in_exile"), true),
      canForceGovernment: yes(r && scalar(r, "can_force_government"), true),
      canPuppet: yes(r && scalar(r, "can_puppet"), true),
      canSendVolunteers: yes(r && scalar(r, "can_send_volunteers"), true),
      warImpact: Number(scalar(b, "war_impact_on_world_tension") ?? 0.25) || 0,
    });
  }
  return out;
}

const yn = (v: boolean) => (v ? "yes" : "no");
export function writeIdeologies(groups: IdeologyGroup[]): string {
  const parts = groups.map((g) =>
    [
      `\t${g.id} = {`,
      "\t\ttypes = {",
      ...g.types.map((t) => `\t\t\t${t} = {\n\t\t\t\tcan_be_randomly_selected = no\n\t\t\t}`),
      "\t\t}",
      `\t\tdynamic_faction_names = {\n\t\t\t"${g.id.toUpperCase()}_FACTION_NAME_1"\n\t\t}`,
      `\t\tcolor = { ${g.color.join(" ")} }`,
      "\t\trules = {",
      `\t\t\tcan_force_government = ${yn(g.canForceGovernment)}`,
      `\t\t\tcan_send_volunteers = ${yn(g.canSendVolunteers)}`,
      `\t\t\tcan_puppet = ${yn(g.canPuppet)}`,
      "\t\t\tcan_lower_tension = yes",
      "\t\t\tcan_only_justify_war_on_threats = no",
      "\t\t\tcan_guarantee_other_ideologies = yes",
      "\t\t\tcan_create_collaboration_government = yes",
      "\t\t}",
      `\t\tcan_host_government_in_exile = ${yn(g.canHostExile)}`,
      `\t\twar_impact_on_world_tension = ${g.warImpact}`,
      "\t\tfaction_impact_on_world_tension = 0.1",
      "\t\tmodifiers = {\n\t\t\tgenerate_wargoal_tension = 0.25\n\t\t}",
      "\t}",
    ].join("\n"),
  );
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\nideologies = {\n${parts.join("\n")}\n}\n`;
}

/** Add or remove a sub-ideology of one of the game's own groups, in the mod's copy of the game's file. */
export const addVanillaType = (src: string, group: string, type: string) => addEntry(src, ["ideologies", group, "types"], type, "{\n\t\t\t\tcan_be_randomly_selected = no\n\t\t\t}");
export const removeVanillaType = (src: string, group: string, type: string) => removeEntries(src, ["ideologies", group, "types"], type);
export const setVanillaColor = (src: string, group: string, c: [number, number, number]) => setRaw(src, ["ideologies", group, "color"], `{ ${c.join(" ")} }`);

export interface IdeologyNames {
  name: string;
  /** names for each sub-ideology */
  types: Record<string, string>;
}
/** The words the game needs for a group and its sub-ideologies. */
export function ideologyLoc(loc: string, g: IdeologyGroup, names: IdeologyNames, only?: { group: boolean; types: string[] }): string {
  const set = (k: string, v: string) => (loc = setLocKey(loc, "english", k, v));
  if (!only || only.group) {
    set(g.id, names.name);
    set(`${g.id}_drift`, `${names.name} drift`);
    set(`${g.id}_desc`, names.name);
  }
  for (const t of only ? only.types : g.types) {
    const n = names.types[t] || names.name;
    set(t, n);
    set(`${t}_desc`, n);
    set(`${t}_noun`, n);
    set(`${t}_adjective`, n);
    set(`${t}_party`, `${n} Party`);
    set(`${t}_party_long`, `${n} Party`);
  }
  return loc;
}
export const groupSprites = (id: string) => [`GFX_ideology_${id}`, `GFX_ideology_${id}_group`];
