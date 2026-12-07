// Start dates (bookmarks): the pick-a-date screen entry, plus what the world looks like on that date:
// who owns each state, who leads each country, and the divisions each country starts with.
import { parseSpans, type SNode, type SVal } from "./edit.ts";
import { setManaged } from "./managed.ts";

export const BOOKMARKS_FILE = "common/bookmarks/kaiserwerk_bookmarks.txt";
export const startFile = (id: string) => `kaiserwerk/startdates/${id}.json`;
export const oobFile = (id: string, tag: string) => `history/units/KW_${tag}_${id}.txt`;
export const bmLocFile = "localisation/english/replace/kaiserwerk_bookmarks_l_english.yml";

export interface BookmarkCountry {
  tag: string;
  ideology: string;
  minor: boolean;
  ideas: string[];
}
export interface Bookmark {
  /** short id used in keys and file names */
  id: string;
  /** y.m.d.h as the game writes it, e.g. 1936.1.1.12 */
  date: string;
  picture: string;
  defaultCountry: string;
  isDefault: boolean;
  countries: BookmarkCountry[];
}
export const bmKey = (id: string, what: "name" | "desc" | string) => `KW_BM_${id.toUpperCase()}_${what.toUpperCase()}`;

type SBlock = Extract<SVal, { kind: "block" }>;
const unq = (s: string) => s.replace(/^"|"$/g, "");
const scalar = (b: SBlock, key: string) => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === key);
  return n?.value.kind === "scalar" ? unq(n.value.text) : undefined;
};

export function parseBookmarks(src: string): Bookmark[] {
  const out: Bookmark[] = [];
  const root = parseSpans(src).entries.find((e) => e.key === "bookmarks" && e.value.kind === "block");
  if (!root || root.value.kind !== "block") return out;
  for (const n of root.value.entries) {
    if (n.key !== "bookmark" || n.value.kind !== "block") continue;
    const b = n.value;
    const name = scalar(b, "name") ?? "";
    const m = /^KW_BM_(.+)_NAME$/.exec(name);
    const countries: BookmarkCountry[] = [];
    for (const c of b.entries as SNode[]) {
      if (!c.key || c.value.kind !== "block" || !/^"?[A-Z0-9]{3}"?$/.test(c.key)) continue;
      const ideas = c.value.entries.find((e) => e.key === "ideas" && e.value.kind === "block");
      countries.push({
        tag: unq(c.key),
        ideology: scalar(c.value, "ideology") ?? "neutrality",
        minor: scalar(c.value, "minor") === "yes",
        ideas: ideas && ideas.value.kind === "block" ? ideas.value.entries.filter((e) => e.key === null && e.value.kind === "scalar").map((e) => (e.value as { text: string }).text) : [],
      });
    }
    out.push({
      id: (m?.[1] ?? name).toLowerCase(),
      date: scalar(b, "date") ?? "1936.1.1.12",
      picture: scalar(b, "picture") ?? "",
      defaultCountry: scalar(b, "default_country") ?? "",
      isDefault: scalar(b, "default") === "yes",
      countries,
    });
  }
  return out;
}

export function writeBookmarks(list: Bookmark[]): string {
  const parts = list.map((b) => {
    const L = ["\tbookmark = {", `\t\tname = ${bmKey(b.id, "name")}`, `\t\tdesc = ${bmKey(b.id, "desc")}`, `\t\tdate = ${b.date}`];
    if (b.picture) L.push(`\t\tpicture = ${b.picture}`);
    if (b.defaultCountry) L.push(`\t\tdefault_country = "${b.defaultCountry}"`);
    if (b.isDefault) L.push("\t\tdefault = yes");
    for (const c of b.countries) {
      L.push(`\t\t"${c.tag}" = {`);
      if (c.minor) L.push("\t\t\tminor = yes");
      else L.push(`\t\t\thistory = "${bmKey(b.id, c.tag + "_desc")}"`);
      L.push(`\t\t\tideology = ${c.ideology}`);
      if (c.ideas.length) L.push(`\t\t\tideas = { ${c.ideas.join(" ")} }`);
      L.push("\t\t}");
    }
    L.push("\t}");
    return L.join("\n");
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\nbookmarks = {\n${parts.join("\n")}\n}\n`;
}

// ---------------------------------------------------------------- the world on that date
export interface Owner { state: number; tag: string }
export interface LeaderStart { tag: string; character: string; promote: boolean }
export interface ArmyStart {
  tag: string;
  /** a preset id from DIVISION_PRESETS, or the name of a template the country already has */
  template: string;
  province: number;
  count: number;
  /** 0-100 */
  experience: number;
  /** 0-100 */
  equipment: number;
  name: string;
}
export interface Situation {
  owners: Owner[];
  leaders: LeaderStart[];
  armies: ArmyStart[];
}
export const emptySituation = (): Situation => ({ owners: [], leaders: [], armies: [] });
export function parseSituation(src: string | null): Situation {
  if (!src) return emptySituation();
  try {
    const j = JSON.parse(src) as Partial<Situation>;
    return { owners: j.owners ?? [], leaders: j.leaders ?? [], armies: j.armies ?? [] };
  } catch {
    return emptySituation();
  }
}

/** year.month.day from a bookmark date (the hour is dropped for history blocks). */
export const historyDate = (date: string) => date.split(".").slice(0, 3).join(".");

export const DIVISION_PRESETS: { id: string; label: string; template: string }[] = [
  { id: "kw_infantry", label: "Infantry division", template: `division_template = {\n\tname = "Infantry Division"\n\tregiments = {\n\t\tinfantry = { x = 0 y = 0 }\n\t\tinfantry = { x = 0 y = 1 }\n\t\tinfantry = { x = 0 y = 2 }\n\t\tinfantry = { x = 1 y = 0 }\n\t\tinfantry = { x = 1 y = 1 }\n\t\tinfantry = { x = 1 y = 2 }\n\t\tinfantry = { x = 2 y = 0 }\n\t\tinfantry = { x = 2 y = 1 }\n\t\tinfantry = { x = 2 y = 2 }\n\t}\n\tsupport = {\n\t\tengineer = { x = 0 y = 0 }\n\t}\n}` },
  { id: "kw_motorised", label: "Motorised division", template: `division_template = {\n\tname = "Motorised Division"\n\tregiments = {\n\t\tmotorized = { x = 0 y = 0 }\n\t\tmotorized = { x = 0 y = 1 }\n\t\tmotorized = { x = 1 y = 0 }\n\t\tmotorized = { x = 1 y = 1 }\n\t\tmotorized = { x = 2 y = 0 }\n\t\tmotorized = { x = 2 y = 1 }\n\t}\n\tsupport = {\n\t\tengineer = { x = 0 y = 0 }\n\t}\n}` },
  { id: "kw_armour", label: "Armoured division", template: `division_template = {\n\tname = "Armoured Division"\n\tregiments = {\n\t\tlight_armor = { x = 0 y = 0 }\n\t\tlight_armor = { x = 0 y = 1 }\n\t\tlight_armor = { x = 1 y = 0 }\n\t\tlight_armor = { x = 1 y = 1 }\n\t\tmotorized = { x = 2 y = 0 }\n\t\tmotorized = { x = 2 y = 1 }\n\t}\n\tsupport = {\n\t\tengineer = { x = 0 y = 0 }\n\t}\n}` },
  { id: "kw_cavalry", label: "Cavalry division", template: `division_template = {\n\tname = "Cavalry Division"\n\tregiments = {\n\t\tcavalry = { x = 0 y = 0 }\n\t\tcavalry = { x = 0 y = 1 }\n\t\tcavalry = { x = 1 y = 0 }\n\t\tcavalry = { x = 1 y = 1 }\n\t}\n}` },
  { id: "kw_mountain", label: "Mountain division", template: `division_template = {\n\tname = "Mountain Division"\n\tregiments = {\n\t\tmountaineers = { x = 0 y = 0 }\n\t\tmountaineers = { x = 0 y = 1 }\n\t\tmountaineers = { x = 0 y = 2 }\n\t\tmountaineers = { x = 1 y = 0 }\n\t\tmountaineers = { x = 1 y = 1 }\n\t\tmountaineers = { x = 1 y = 2 }\n\t}\n}` },
];
const presetName = (id: string) => /name = "([^"]+)"/.exec(DIVISION_PRESETS.find((p) => p.id === id)?.template ?? "")?.[1];

/** The order-of-battle file for one country on one start date. */
export function writeOob(a: ArmyStart[]): string {
  const used = [...new Set(a.map((x) => x.template).filter((t) => DIVISION_PRESETS.some((p) => p.id === t)))];
  const out = ["# Written by Kaiserwerk.", "units = {"];
  for (const x of a)
    for (let i = 0; i < Math.max(1, x.count); i++)
      out.push(
        "\tdivision = {",
        `\t\tname = "${(x.name || "Division").replace(/"/g, "")}${x.count > 1 ? ` ${i + 1}` : ""}"`,
        `\t\tlocation = ${x.province}`,
        `\t\tdivision_template = "${presetName(x.template) ?? x.template}"`,
        `\t\tstart_experience_factor = ${(x.experience / 100).toFixed(2)}`,
        `\t\tstart_equipment_factor = ${(x.equipment / 100).toFixed(2)}`,
        "\t}",
      );
  out.push("}", "");
  for (const id of used) out.push(DIVISION_PRESETS.find((p) => p.id === id)!.template, "");
  return out.join("\n");
}

/** Dated history of a state: owner and controller on the date. */
export const stateOwnerText = (src: string, date: string, tag: string | null, id = ""): string =>
  setManaged(src, ["history", historyDate(date)], `startdate_${id}`, tag ? `owner = ${tag}\ncontroller = ${tag}` : "");

/** Dated history of a country: leaders and the order of battle for the date. */
export function countryStartText(src: string, date: string, leaders: LeaderStart[], oob: string | null, id: string): string {
  const lines: string[] = [];
  for (const l of leaders) {
    lines.push(`recruit_character = ${l.character}`);
    if (l.promote) lines.push(`promote_character = ${l.character}`);
  }
  if (oob) lines.push(`oob = "${oob}"`);
  return setManaged(src, [historyDate(date)], `startdate_${id}`, lines.join("\n"));
}
