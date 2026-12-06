// National spirits (ideas): the mod's own file is generated completely from this model.
import { getBlock, getNum, getStr, isBlock, parse } from "./script.ts";

export interface IdeaMod { key: string; value: number | boolean }
export interface Idea {
  id: string;
  /** sprite short name: the game shows GFX_idea_<picture> */
  picture: string;
  modifiers: IdeaMod[];
  /** only this country may have it (empty = anyone) */
  tag: string;
}

export const IDEAS_FILE = "common/ideas/kaiserwerk_spirits.txt";

export function parseIdeas(src: string): Idea[] {
  const out: Idea[] = [];
  const country = getBlock(getBlock(parse(src), "ideas"), "country");
  for (const e of country?.entries ?? []) {
    if (!e.key || !isBlock(e.value)) continue;
    const b = e.value;
    const mods: IdeaMod[] = [];
    for (const m of getBlock(b, "modifier")?.entries ?? []) {
      if (!m.key || typeof m.value !== "string") continue;
      mods.push({ key: m.key, value: m.value === "yes" ? true : m.value === "no" ? false : Number(m.value) });
    }
    out.push({ id: e.key, picture: getStr(b, "picture") ?? "", modifiers: mods, tag: getStr(getBlock(b, "allowed"), "original_tag") ?? "" });
  }
  void getNum;
  return out;
}

const fmt = (v: number | boolean) => (typeof v === "boolean" ? (v ? "yes" : "no") : String(Math.round(v * 1000) / 1000));

export function writeIdeas(ideas: Idea[]): string {
  const body = ideas.map((i) => {
    const L = [`\t\t${i.id} = {`, "\t\t\tallowed = {", i.tag ? `\t\t\t\toriginal_tag = ${i.tag}` : "\t\t\t\talways = yes", "\t\t\t}", "\t\t\tremoval_cost = -1"];
    if (i.picture) L.push(`\t\t\tpicture = ${i.picture}`);
    L.push("\t\t\tmodifier = {", ...i.modifiers.map((m) => `\t\t\t\t${m.key} = ${fmt(m.value)}`), "\t\t\t}", "\t\t}");
    return L.join("\n");
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\nideas = {\n\tcountry = {\n${body.join("\n")}\n\t}\n}\n`;
}

export function upsertIdea(src: string, idea: Idea): string {
  const all = parseIdeas(src);
  const i = all.findIndex((x) => x.id === idea.id);
  if (i >= 0) all[i] = idea;
  else all.push(idea);
  return writeIdeas(all);
}
export const removeIdea = (src: string, id: string) => writeIdeas(parseIdeas(src).filter((x) => x.id !== id));
