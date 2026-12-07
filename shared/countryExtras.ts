// Country extras: names and flags that change with the government, and cosmetic tags
// (a new name and flag a country takes on through an effect, such as "Empire of X").
import { setManagedRoot } from "./managed.ts";
import { setLocKey } from "./stateEdit.ts";
import type { FlagDesign, RGB } from "./flag.ts";

export const EXTRAS_FILE = "kaiserwerk/country_extras.json";
export const COSMETIC_FILE = "common/countries/cosmetic.txt";
export const EXTRAS_LOC = "localisation/english/replace/kaiserwerk_extras_l_english.yml";

export type FlagSpec = { kind: "design"; design: FlagDesign; colors: RGB[] } | { kind: "picture" } | null;
export interface Cosmetic { id: string; name: string; adjective: string; color: RGB; flag: FlagSpec }
export interface GovernmentName { tag: string; ideology: string; name: string; adjective: string; flag: FlagSpec }
export interface Extras { cosmetic: Cosmetic[]; governments: GovernmentName[] }
export const emptyExtras = (): Extras => ({ cosmetic: [], governments: [] });

export function parseExtras(src: string | null): Extras {
  if (!src) return emptyExtras();
  try {
    const j = JSON.parse(src) as Partial<Extras>;
    return { cosmetic: j.cosmetic ?? [], governments: j.governments ?? [] };
  } catch {
    return emptyExtras();
  }
}

export const cosmeticId = (name: string) => "KW_" + (name.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "TAG");
export const flagName = (tag: string, ideology: string) => `${tag}_${ideology}`;

export function cosmeticText(list: Cosmetic[]): string {
  return list.map((c) => `${c.id} = {\n\tcolor = { ${c.color.join(" ")} }\n\tcolor_ui = { ${c.color.map((x) => Math.min(255, Math.round(x * 1.25 + 10))).join(" ")} }\n}`).join("\n");
}

/** Files that follow from the model, given the text of the game's cosmetic.txt. */
export function extrasFiles(e: Extras, vanillaCosmetic: string, loc: string): Record<string, string | null> {
  let l = loc;
  for (const c of e.cosmetic) {
    l = setLocKey(l, "english", c.id, c.name);
    l = setLocKey(l, "english", `${c.id}_DEF`, c.name);
    l = setLocKey(l, "english", `${c.id}_ADJ`, c.adjective || c.name);
  }
  for (const g of e.governments) {
    const k = flagName(g.tag, g.ideology);
    l = setLocKey(l, "english", k, g.name);
    l = setLocKey(l, "english", `${k}_DEF`, g.name);
    l = setLocKey(l, "english", `${k}_ADJ`, g.adjective || g.name);
  }
  const cos = setManagedRoot(vanillaCosmetic, "cosmetic", cosmeticText(e.cosmetic));
  return {
    [EXTRAS_FILE]: e.cosmetic.length || e.governments.length ? JSON.stringify(e) : null,
    [COSMETIC_FILE]: e.cosmetic.length || cos.trim() !== vanillaCosmetic.trim() ? cos : null,
    [EXTRAS_LOC]: l,
  };
}
