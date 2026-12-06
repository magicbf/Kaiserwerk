// The game's modifier list, read from documentation/modifiers_documentation.md, so effects of ideas and
// the like can be picked from a list instead of typed.
export interface ModifierDef {
  key: string;
  kind: "number" | "bool";
  decimals: number;
  /** scopes the game lists it under: country, army, naval, politics, ... */
  categories: string[];
}

export function parseModifierDoc(md: string): ModifierDef[] {
  const out: ModifierDef[] = [];
  const start = md.search(/^## [a-z_0-9]+\s*$/m);
  if (start < 0) return out;
  const re = /^## ([A-Za-z0-9_<>]+)\s*\n([\s\S]*?)(?=^## |\s*$(?![\s\S]))/gm;
  for (const m of md.slice(start).matchAll(re)) {
    const key = m[1];
    if (key.includes("<")) continue;
    const body = m[2];
    const dec = /Number with (\d+) decimal/i.exec(body);
    const cat = /\*\*Categories\*\*:\s*(.+)/i.exec(body);
    if (!dec && !/Boolean/i.test(body)) continue;
    out.push({ key, kind: dec ? "number" : "bool", decimals: dec ? Number(dec[1]) : 0, categories: cat ? cat[1].split(",").map((s) => s.trim()).filter(Boolean) : [] });
  }
  return out;
}

/** A readable name when the game has no text for the modifier. */
export const humanKey = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Modifiers where the number is a fraction shown as a percentage in game (0.1 = 10%). */
export const isFactor = (k: string) => /(_factor|_bonus|_multiplier|_modifier)$|^.*_(?:speed|cost|efficiency|gain|loss)$/.test(k) && !/_(?:slots?|count)$/.test(k);
