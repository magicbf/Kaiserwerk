// Checks for the map painter, start dates, diplomacy and ideologies: pure functions over the mod's files.
import { parseDiplomacy, DIPLOMACY_FILE } from "./diplomacy.ts";
import { IDEOLOGY_FILE, parseIdeologies } from "./ideologies.ts";
import { PAINT_FILE, parsePaint } from "./mapfiles.ts";
import { BOOKMARKS_FILE, parseBookmarks } from "./startdate.ts";
import { checkScripted, parseScripted, SCRIPTED_FILE } from "./scripted.ts";
import { checkWindows, parseWindows, WINDOWS_FILE } from "./windows.ts";
import type { Issue } from "./validate.ts";

export function checkExtras(files: Map<string, string>, vanillaGroups: string[] = []): Issue[] {
  const out: Issue[] = [];
  const paint = parsePaint(files.get(PAINT_FILE) ?? null) as ReturnType<typeof parsePaint> & { built?: number };
  const n = paint.strokes.length + paint.rivers.length;
  if (n && (paint.built ?? 0) !== n)
    out.push({ level: "warning", file: PAINT_FILE, message: "Brush strokes or rivers have not been built into the map images yet, so the game will not see them.", hint: "Map painter, then Build map images." });

  for (const b of parseBookmarks(files.get(BOOKMARKS_FILE) ?? "")) {
    if (!b.picture) out.push({ level: "warning", file: BOOKMARKS_FILE, message: `Start date ${b.id} has no picture.`, hint: "Choose or upload one under Start dates." });
    if (!b.countries.length) out.push({ level: "error", file: BOOKMARKS_FILE, message: `Start date ${b.id} lists no countries, so there is nobody to play.` });
    else if (b.defaultCountry && !b.countries.some((c) => c.tag === b.defaultCountry)) out.push({ level: "error", file: BOOKMARKS_FILE, message: `Start date ${b.id}: the default country ${b.defaultCountry} is not in its list.` });
  }

  const d = parseDiplomacy(files.get(DIPLOMACY_FILE) ?? null);
  for (const f of d.factions) if (!f.leader) out.push({ level: "error", file: DIPLOMACY_FILE, message: `Faction "${f.name || f.id}" has no leader.` });
  for (const w of d.wars) if (w.attacker && w.attacker === w.defender) out.push({ level: "error", file: DIPLOMACY_FILE, message: `${w.attacker} cannot declare war on itself.` });
  for (const r of d.relations) if (r.from && r.from === r.to) out.push({ level: "error", file: DIPLOMACY_FILE, message: `${r.from} cannot have a treaty with itself.` });

  for (const g of parseIdeologies(files.get(IDEOLOGY_FILE) ?? "")) {
    if (!g.types.length) out.push({ level: "error", file: IDEOLOGY_FILE, message: `Ideology ${g.id} has no sub-ideology.`, hint: "Add at least one under Ideologies." });
    if (vanillaGroups.includes(g.id)) out.push({ level: "error", file: IDEOLOGY_FILE, message: `Ideology ${g.id} has the same id as one of the game's.` });
  }
  for (const c of checkScripted(parseScripted(files.get(SCRIPTED_FILE) ?? null))) out.push({ level: c.level, file: SCRIPTED_FILE, message: `${c.id}: ${c.message}` });
  for (const m of checkWindows(parseWindows(files.get(WINDOWS_FILE) ?? null))) out.push({ level: "warning", file: WINDOWS_FILE, message: m });
  return out;
}
