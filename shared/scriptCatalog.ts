// The effects and conditions people use most, with plain-English names and typed fields,
// so they can be built by clicking. Anything else from the game's documentation still works
// as a plain entry. Keys and field names follow the game's script exactly.

export type FieldType =
  | "number"
  | "int"
  | "percent"
  | "bool"
  | "tag"
  | "state"
  | "ideology"
  | "ideology_type"
  | "cosmetic"
  | "idea"
  | "building"
  | "focus"
  | "tech"
  | "event"
  | "decision"
  | "flag"
  | "text"
  | "loc"
  | "date"
  | "resource"
  | "equipment"
  | "character"
  | "category"
  | "wargoal"
  | "dlc"
  | "trait";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  optional?: boolean;
  default?: string;
}

export type Kind = "effect" | "trigger";
export type Scope = "country" | "state" | "character" | "any";

export interface CatalogEntry {
  key: string;
  label: string;
  kind: Kind;
  group: string;
  scope: Scope;
  /** `key = <value>` */
  value?: FieldType;
  /** `key = { field = x ... }` */
  fields?: Field[];
  /** a trigger written with a comparison, e.g. has_stability > 0.5 */
  compare?: boolean;
  /** default value when added */
  default?: string;
  help?: string;
}

/** Blocks that hold other effects or conditions. */
export interface ScopeEntry {
  key: string;
  label: string;
  /** what goes inside */
  inner: Kind;
  /** where it can be used */
  kind: Kind;
  /** has a limit = { } condition block */
  limit?: boolean;
  help?: string;
}

const E = (key: string, label: string, group: string, rest: Partial<CatalogEntry> = {}): CatalogEntry => ({ key, label, kind: "effect", group, scope: "country", ...rest });
const T = (key: string, label: string, group: string, rest: Partial<CatalogEntry> = {}): CatalogEntry => ({ key, label, kind: "trigger", group, scope: "country", ...rest });

export const CATALOG: CatalogEntry[] = [
  // ---- effects: politics
  E("add_political_power", "Add political power", "Politics", { value: "number", default: "50" }),
  E("add_stability", "Add stability", "Politics", { value: "percent", default: "0.05", help: "0.05 is +5%" }),
  E("add_war_support", "Add war support", "Politics", { value: "percent", default: "0.05", help: "0.05 is +5%" }),
  E("add_popularity", "Add party popularity", "Politics", { fields: [{ key: "ideology", label: "Ideology", type: "ideology" }, { key: "popularity", label: "Amount", type: "percent", default: "0.1" }] }),
  E("set_politics", "Change government", "Politics", { fields: [{ key: "ruling_party", label: "Ruling party", type: "ideology" }, { key: "elections_allowed", label: "Elections", type: "bool", optional: true }] }),
  E("set_cosmetic_tag", "Change the country's name and flag", "Politics", { value: "cosmetic", help: "Uses a cosmetic tag from Names & flags" }),
  E("drop_cosmetic_tag", "Go back to the normal name and flag", "Politics", { value: "bool", default: "yes" }),
  E("add_ideology", "Add a sub-ideology", "Politics", { value: "ideology_type", help: "Switches on a sub-ideology of the current government group" }),
  E("remove_ideology", "Remove a sub-ideology", "Politics", { value: "ideology_type" }),
  E("start_civil_war", "Start a civil war", "Politics", { fields: [{ key: "ideology", label: "Rebel ideology", type: "ideology" }, { key: "size", label: "Rebel share", type: "percent", default: "0.5" }] }),
  E("add_ideas", "Add national spirit", "Politics", { value: "idea" }),
  E("remove_ideas", "Remove national spirit", "Politics", { value: "idea" }),
  E("swap_ideas", "Replace national spirit", "Politics", { fields: [{ key: "remove_idea", label: "Remove", type: "idea" }, { key: "add_idea", label: "Add", type: "idea" }] }),
  E("add_timed_idea", "Add national spirit for a time", "Politics", { fields: [{ key: "idea", label: "Spirit", type: "idea" }, { key: "days", label: "Days", type: "int", default: "180" }] }),
  E("add_country_leader_trait", "Give the leader a trait", "Politics", { value: "trait" }),
  E("recruit_character", "Recruit a character", "Politics", { value: "character" }),
  E("set_cosmetic_tag", "Rename country (cosmetic tag)", "Politics", { value: "text" }),
  E("set_party_name", "Rename a party", "Politics", { fields: [{ key: "ideology", label: "Ideology", type: "ideology" }, { key: "long_name", label: "Full name", type: "loc" }, { key: "name", label: "Short name", type: "loc" }] }),
  E("add_command_power", "Add command power", "Military", { value: "number", default: "25" }),
  // ---- effects: military
  E("add_manpower", "Add manpower", "Military", { value: "int", default: "10000" }),
  E("army_experience", "Add army experience", "Military", { value: "number", default: "25" }),
  E("navy_experience", "Add navy experience", "Military", { value: "number", default: "25" }),
  E("air_experience", "Add air experience", "Military", { value: "number", default: "25" }),
  E("add_equipment_to_stockpile", "Add equipment", "Military", { fields: [{ key: "type", label: "Equipment", type: "equipment", default: "infantry_equipment" }, { key: "amount", label: "Amount", type: "int", default: "1000" }] }),
  // ---- effects: research & industry
  E("add_research_slot", "Add research slot", "Research & industry", { value: "int", default: "1" }),
  E("add_tech_bonus", "Research bonus", "Research & industry", { fields: [{ key: "name", label: "Name (text key)", type: "loc" }, { key: "bonus", label: "Bonus", type: "percent", default: "0.5" }, { key: "uses", label: "Uses", type: "int", default: "1" }, { key: "category", label: "Category", type: "category" }] }),
  E("inherit_technology", "Copy another country's technology", "Research & industry", { value: "tag" }),
  E("add_offsite_building", "Add an off-map building", "Research & industry", { fields: [{ key: "type", label: "Building", type: "building", default: "arms_factory" }, { key: "level", label: "Amount", type: "int", default: "1" }] }),
  E("add_building_construction", "Build in this state", "Research & industry", { scope: "state", fields: [{ key: "type", label: "Building", type: "building", default: "industrial_complex" }, { key: "level", label: "Levels", type: "int", default: "1" }, { key: "instant_build", label: "Instantly", type: "bool", default: "yes" }] }),
  E("add_extra_state_shared_building_slots", "Add building slots in this state", "Research & industry", { scope: "state", value: "int", default: "1" }),
  E("add_resource", "Add resources to a state", "Research & industry", { fields: [{ key: "type", label: "Resource", type: "resource", default: "steel" }, { key: "amount", label: "Amount", type: "int", default: "8" }, { key: "state", label: "State", type: "state" }] }),
  // ---- effects: territory
  E("add_state_core", "Make a state a core", "Territory", { value: "state" }),
  E("add_state_claim", "Claim a state", "Territory", { value: "state" }),
  E("transfer_state", "Take a state", "Territory", { value: "state" }),
  E("set_capital", "Move the capital", "Territory", { fields: [{ key: "state", label: "State", type: "state" }] }),
  E("add_core_of", "Make this state a core of", "Territory", { scope: "state", value: "tag" }),
  E("add_claim_by", "Let a country claim this state", "Territory", { scope: "state", value: "tag" }),
  E("set_state_category", "Set this state's category", "Territory", { scope: "state", value: "text", default: "city" }),
  E("release", "Release a country", "Territory", { value: "tag" }),
  E("release_puppet", "Release as a puppet", "Territory", { value: "tag" }),
  // ---- effects: diplomacy
  E("create_wargoal", "Justify a war goal", "Diplomacy", { fields: [{ key: "type", label: "War goal", type: "wargoal", default: "take_state_focus" }, { key: "target", label: "Against", type: "tag" }] }),
  E("declare_war_on", "Declare war", "Diplomacy", { fields: [{ key: "target", label: "On", type: "tag" }, { key: "type", label: "War goal", type: "wargoal", default: "annex_everything" }] }),
  E("annex_country", "Annex a country", "Diplomacy", { fields: [{ key: "target", label: "Country", type: "tag" }, { key: "transfer_troops", label: "Take its army", type: "bool", default: "yes" }] }),
  E("puppet", "Make a puppet", "Diplomacy", { value: "tag" }),
  E("give_guarantee", "Guarantee independence", "Diplomacy", { value: "tag" }),
  E("give_military_access", "Give military access", "Diplomacy", { value: "tag" }),
  E("add_to_faction", "Invite into faction", "Diplomacy", { value: "tag" }),
  E("create_faction", "Create a faction", "Diplomacy", { value: "loc" }),
  E("leave_faction", "Leave the faction", "Diplomacy", { value: "bool", default: "yes" }),
  E("add_opinion_modifier", "Change opinion", "Diplomacy", { fields: [{ key: "target", label: "Of", type: "tag" }, { key: "modifier", label: "Opinion modifier", type: "text", default: "medium_increase" }] }),
  E("add_ai_strategy", "Tell the AI what to want", "Diplomacy", { fields: [{ key: "type", label: "Strategy", type: "text", default: "conquer" }, { key: "id", label: "Target (tag or id)", type: "text", default: "GER" }, { key: "value", label: "Strength", type: "int", default: "100" }] }),
  E("diplomatic_relation", "Set a diplomatic relation", "Diplomacy", { fields: [{ key: "country", label: "With", type: "tag" }, { key: "relation", label: "Relation", type: "text", default: "non_aggression_pact" }, { key: "active", label: "Active", type: "bool", default: "yes" }] }),
  E("add_named_threat", "Raise world tension", "Diplomacy", { fields: [{ key: "threat", label: "Amount", type: "number", default: "2" }, { key: "name", label: "Reason (text key)", type: "loc" }] }),
  // ---- effects: story
  E("country_event", "Fire an event", "Story", { fields: [{ key: "id", label: "Event", type: "event" }, { key: "days", label: "After days", type: "int", optional: true }] }),
  E("news_event", "Fire a news event", "Story", { fields: [{ key: "id", label: "Event", type: "event" }, { key: "days", label: "After days", type: "int", optional: true }] }),
  E("set_country_flag", "Set a flag", "Story", { value: "flag" }),
  E("clr_country_flag", "Clear a flag", "Story", { value: "flag" }),
  E("set_global_flag", "Set a global flag", "Story", { value: "flag" }),
  E("activate_decision", "Activate a decision", "Story", { value: "decision" }),
  E("unlock_decision_tooltip", "Show a decision as unlocked", "Story", { value: "decision" }),
  E("load_focus_tree", "Switch focus tree", "Story", { value: "text" }),
  E("custom_effect_tooltip", "Show a custom tooltip", "Story", { value: "loc" }),

  // ---- triggers
  T("always", "Always", "Basics", { value: "bool", default: "yes" }),
  T("tag", "Country is", "Country", { value: "tag" }),
  T("original_tag", "Country started as", "Country", { value: "tag" }),
  T("exists", "Exists", "Country", { value: "bool", default: "yes" }),
  T("country_exists", "Another country exists", "Country", { value: "tag" }),
  T("is_ai", "Is run by the AI", "Country", { value: "bool", default: "yes" }),
  T("is_major", "Is a major power", "Country", { value: "bool", default: "yes" }),
  T("is_puppet", "Is a puppet", "Country", { value: "bool", default: "yes" }),
  T("is_subject_of", "Is a subject of", "Country", { value: "tag" }),
  T("has_government", "Government is", "Politics", { value: "ideology" }),
  T("has_idea", "Has national spirit", "Politics", { value: "idea" }),
  T("has_completed_focus", "Completed focus", "Politics", { value: "focus" }),
  T("has_country_flag", "Has flag", "Politics", { value: "flag" }),
  T("has_global_flag", "Global flag is set", "Politics", { value: "flag" }),
  T("has_cosmetic_tag", "Has cosmetic tag", "Politics", { value: "text" }),
  T("has_stability", "Stability", "Politics", { value: "percent", compare: true, default: "0.5" }),
  T("has_war_support", "War support", "Politics", { value: "percent", compare: true, default: "0.5" }),
  T("has_political_power", "Political power", "Politics", { value: "number", compare: true, default: "100" }),
  T("has_civil_war", "Is in a civil war", "Politics", { value: "bool", default: "yes" }),
  T("has_tech", "Has researched", "Research & industry", { value: "tech" }),
  T("num_of_factories", "Number of factories", "Research & industry", { value: "int", compare: true, default: "20" }),
  T("num_of_military_factories", "Military factories", "Research & industry", { value: "int", compare: true, default: "10" }),
  T("num_of_civilian_factories", "Civilian factories", "Research & industry", { value: "int", compare: true, default: "10" }),
  T("has_war", "Is at war", "War", { value: "bool", default: "yes" }),
  T("has_war_with", "Is at war with", "War", { value: "tag" }),
  T("has_defensive_war", "Is defending", "War", { value: "bool", default: "yes" }),
  T("has_capitulated", "Has capitulated", "War", { value: "bool", default: "yes" }),
  T("surrender_progress", "Surrender progress", "War", { value: "percent", compare: true, default: "0.5" }),
  T("is_in_faction", "Is in a faction", "Diplomacy", { value: "bool", default: "yes" }),
  T("is_in_faction_with", "Is in a faction with", "Diplomacy", { value: "tag" }),
  T("threat", "World tension", "Diplomacy", { value: "percent", compare: true, default: "0.5" }),
  T("owns_state", "Owns state", "Territory", { value: "state" }),
  T("controls_state", "Controls state", "Territory", { value: "state" }),
  T("num_of_controlled_states", "Number of controlled states", "Territory", { value: "int", compare: true, default: "10" }),
  T("is_core_of", "This state is a core of", "Territory", { scope: "state", value: "tag" }),
  T("is_owned_by", "This state is owned by", "Territory", { scope: "state", value: "tag" }),
  T("is_controlled_by", "This state is controlled by", "Territory", { scope: "state", value: "tag" }),
  T("is_coastal", "This state is coastal", "Territory", { scope: "state", value: "bool", default: "yes" }),
  T("date", "Date", "Time", { value: "date", compare: true, default: "1939.1.1" }),
  T("has_dlc", "DLC is active", "Time", { value: "dlc" }),
  T("is_historical_focus_on", "Historical AI is on", "Time", { value: "bool", default: "yes" }),
];

export const SCOPES: ScopeEntry[] = [
  { key: "if", label: "If…", kind: "effect", inner: "effect", limit: true, help: "Do these only when the condition holds" },
  { key: "else", label: "Otherwise", kind: "effect", inner: "effect" },
  { key: "hidden_effect", label: "Hidden (no tooltip)", kind: "effect", inner: "effect" },
  { key: "every_owned_state", label: "Every owned state", kind: "effect", inner: "effect", limit: true },
  { key: "random_owned_state", label: "One random owned state", kind: "effect", inner: "effect", limit: true },
  { key: "every_country", label: "Every country", kind: "effect", inner: "effect", limit: true },
  { key: "random_country", label: "One random country", kind: "effect", inner: "effect", limit: true },
  { key: "every_neighbor_country", label: "Every neighbour", kind: "effect", inner: "effect", limit: true },
  { key: "capital_scope", label: "In the capital state", kind: "effect", inner: "effect" },
  { key: "AND", label: "All of these", kind: "trigger", inner: "trigger" },
  { key: "OR", label: "Any of these", kind: "trigger", inner: "trigger" },
  { key: "NOT", label: "None of these", kind: "trigger", inner: "trigger" },
  { key: "any_owned_state", label: "Any owned state…", kind: "trigger", inner: "trigger" },
  { key: "all_owned_state", label: "All owned states…", kind: "trigger", inner: "trigger" },
  { key: "any_country", label: "Any country…", kind: "trigger", inner: "trigger" },
  { key: "any_neighbor_country", label: "Any neighbour…", kind: "trigger", inner: "trigger" },
];

export const SPECIAL_KEYS = new Set(["limit", "else_if", "tooltip"]);

export const catalogFor = (kind: Kind) => CATALOG.filter((c) => c.kind === kind);
/** A plain-words explanation of a catalog entry, for hover help. */
export function explainEntry(e: CatalogEntry): string {
  const what = e.kind === "effect" ? "Makes this happen" : "Is true when";
  const fill = e.fields?.length ? ` You fill in: ${e.fields.map((f) => f.label.toLowerCase()).join(", ")}.` : e.value && e.value !== "bool" ? ` You fill in a ${e.value === "tag" ? "country" : e.value}.` : "";
  const where = e.scope === "state" ? " Works inside a state." : e.scope === "character" ? " Works on a character." : "";
  return `${e.help ? `${e.help}. ` : ""}${what}: ${e.label.toLowerCase()}.${fill}${where}`.replace(/\.\.+/g, ".");
}

/** The mod's own scripted effects and triggers, offered in the same menus. */
export function setExtraEntries(list: CatalogEntry[]) {
  for (let i = CATALOG.length - 1; i >= 0; i--) if (CATALOG[i].group === "My scripted") CATALOG.splice(i, 1);
  CATALOG.push(...list);
}
export const findEntry = (kind: Kind, key: string | null) => (key ? CATALOG.find((c) => c.kind === kind && c.key === key) : undefined);
export const findScope = (key: string | null) => (key ? SCOPES.find((s) => s.key.toLowerCase() === key.toLowerCase()) : undefined);
export const isTagScope = (key: string | null) => !!key && /^[A-Z][A-Z0-9]{2}$/.test(key);
export const isStateScope = (key: string | null) => !!key && /^\d+$/.test(key);

/** Script for a newly added entry, as a tree node. */
export function newNode(e: CatalogEntry): { key: string; op: string; value: string | { key: string; op: string; value: string }[] } {
  if (e.fields) return { key: e.key, op: "=", value: e.fields.filter((f) => !f.optional).map((f) => ({ key: f.key, op: "=", value: f.default ?? defaultFor(f.type) })) };
  return { key: e.key, op: e.compare ? ">" : "=", value: e.default ?? defaultFor(e.value ?? "text") };
}

export function defaultFor(t: FieldType): string {
  switch (t) {
    case "bool":
      return "yes";
    case "number":
    case "int":
      return "1";
    case "percent":
      return "0.1";
    case "ideology":
      return "democratic";
    case "ideology_type":
      return "conservatism";
    case "date":
      return "1939.1.1";
    case "tag":
      return "GER";
    case "state":
      return "64";
    default:
      return "";
  }
}
