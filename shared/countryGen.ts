// Files for a brand-new country: tag registration, country file, history and localisation.
import { setLocKey } from "./stateEdit.ts";

export const IDEOLOGIES = ["democratic", "communism", "fascism", "neutrality"] as const;
export type Ideology = (typeof IDEOLOGIES)[number];
export const IDEOLOGY_LABEL: Record<Ideology, string> = { democratic: "Democratic", communism: "Communist", fascism: "Fascist", neutrality: "Non-aligned" };

export const CULTURES = [
  { id: "western_european", label: "Western European" },
  { id: "eastern_european", label: "Eastern European" },
  { id: "middle_eastern", label: "Middle Eastern" },
  { id: "african", label: "African" },
  { id: "southamerican", label: "South American" },
  { id: "commonwealth", label: "Commonwealth" },
  { id: "asian", label: "Asian" },
];

export const COUNTRY_TAGS_FILE = "common/country_tags/kaiserwerk_countries.txt";
export const COUNTRY_LOC_FILE = "localisation/english/replace/kaiserwerk_countries_l_english.yml";

// Words the script parser treats specially, and Windows device names (the tag becomes a file name).
const RESERVED = new Set(["AND", "NOT", "CON", "PRN", "AUX", "NUL", "OOB", "TAG", "ROOT", "FROM", "PREV", "THIS"]);

export function tagProblem(tag: string, existing: Set<string>): string | null {
  if (!/^[A-Z][A-Z0-9]{2}$/.test(tag)) return "Three characters: a capital letter, then capitals or digits";
  if (RESERVED.has(tag)) return `${tag} is reserved`;
  if (/^D\d\d$/.test(tag)) return "D01 to D99 are used by the game for civil-war countries";
  if (existing.has(tag)) return `${tag} is already a country`;
  return null;
}

export interface NewCountry {
  tag: string;
  name: string;
  adjective: string;
  color: [number, number, number];
  culture: string;
  ideology: Ideology;
  popularity: number; // ruling party's popularity, the rest is shared out
  capital: number | null;
  electionsAllowed: boolean;
  stability: number;
  warSupport: number;
  researchSlots: number;
}

export const safeFileName = (s: string) => s.replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, " ") || "Country";

export function countryFile(c: NewCountry): string {
  return [
    `graphical_culture = ${c.culture}_gfx`,
    `graphical_culture_2d = ${c.culture}_2d`,
    "",
    `color = { ${c.color.join(" ")} }`,
    "",
  ].join("\n");
}

export function popularities(ideology: Ideology, popularity: number): Record<Ideology, number> {
  const rest = IDEOLOGIES.filter((i) => i !== ideology);
  const ruling = Math.max(1, Math.min(100, Math.round(popularity)));
  const share = 100 - ruling;
  const out = { [ideology]: ruling } as Record<Ideology, number>;
  rest.forEach((i, k) => (out[i] = Math.floor(share / rest.length) + (k < share % rest.length ? 1 : 0)));
  return out;
}

export function historyFile(c: NewCountry): string {
  const pop = popularities(c.ideology, c.popularity);
  return [
    ...(c.capital ? [`capital = ${c.capital}`] : []),
    "",
    `set_research_slots = ${c.researchSlots}`,
    `set_stability = ${(c.stability / 100).toFixed(2)}`,
    `set_war_support = ${(c.warSupport / 100).toFixed(2)}`,
    "",
    "set_politics = {",
    `\truling_party = ${c.ideology}`,
    '\tlast_election = "1932.1.1"',
    "\telection_frequency = 48",
    `\telections_allowed = ${c.electionsAllowed ? "yes" : "no"}`,
    "}",
    "",
    "set_popularities = {",
    ...IDEOLOGIES.map((i) => `\t${i} = ${pop[i]}`),
    "}",
    "",
  ].join("\n");
}

/** All text files for the country. `tagsText`/`locText` are the mod's current files (or ""). */
export function newCountryFiles(c: NewCountry, tagsText: string, locText: string, countryRel: string): Record<string, string> {
  const line = `${c.tag} = "${countryRel.replace(/^common\//, "")}"`;
  const tags = tagsText.trim() ? `${tagsText.replace(/\s*$/, "")}\n${line}\n` : `# Countries added by Kaiserwerk\n${line}\n`;
  let loc = locText;
  loc = setLocKey(loc, "english", c.tag, c.name);
  loc = setLocKey(loc, "english", `${c.tag}_DEF`, c.name);
  loc = setLocKey(loc, "english", `${c.tag}_ADJ`, c.adjective);
  return {
    [COUNTRY_TAGS_FILE]: tags,
    [countryRel]: countryFile(c),
    [`history/countries/${c.tag} - ${safeFileName(c.name)}.txt`]: historyFile(c),
    [COUNTRY_LOC_FILE]: loc,
  };
}
