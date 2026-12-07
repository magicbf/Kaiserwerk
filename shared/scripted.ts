// Scripted effects and triggers: reusable pieces you build once and pick from the same menus as the game's own.
// The model lives in the mod (kaiserwerk/scripted.json); the game's two files are generated from it.
import type { CatalogEntry } from "./scriptCatalog.ts";

export const SCRIPTED_FILE = "kaiserwerk/scripted.json";
export const EFFECTS_FILE = "common/scripted_effects/kaiserwerk_effects.txt";
export const TRIGGERS_FILE = "common/scripted_triggers/kaiserwerk_triggers.txt";
export const SCRIPTED_GROUP = "My scripted";

export type ScriptedKind = "effect" | "trigger";
export interface Scripted {
  /** the name the game uses, e.g. kw_boost_industry */
  id: string;
  kind: ScriptedKind;
  /** plain-English name shown in the menus */
  label: string;
  /** what it does, for you */
  help: string;
  /** names of the blanks, filled in each time it is used, e.g. AMOUNT */
  params: string[];
  /** the script inside, as text */
  body: string;
}

export const idProblem = (id: string, taken: string[]): string | null => {
  if (!/^[a-z][a-z0-9_]*$/.test(id)) return "Lower-case letters, digits and _, starting with a letter";
  if (taken.includes(id)) return "Another one already has this name";
  return null;
};
export const paramProblem = (p: string): string | null => (/^[A-Z][A-Z0-9_]*$/.test(p) ? null : "Capital letters, digits and _");

export function parseScripted(src: string | null): Scripted[] {
  if (!src) return [];
  try {
    const j = JSON.parse(src) as { items?: Scripted[] };
    return (j.items ?? []).filter((x) => x && typeof x.id === "string");
  } catch {
    return [];
  }
}
export const writeScriptedModel = (list: Scripted[]) => JSON.stringify({ items: list });

const indent = (t: string) =>
  t
    .trim()
    .split(/\r?\n/)
    .map((l) => `\t${l}`)
    .join("\n");
function fileFor(list: Scripted[]): string | null {
  if (!list.length) return null;
  const parts = list.map((s) => `${s.help ? `# ${s.help.replace(/\s+/g, " ")}\n` : ""}${s.id} = {\n${s.body.trim() ? indent(s.body) + "\n" : ""}}`);
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\n${parts.join("\n\n")}\n`;
}
/** All three files for the model; null means the file should not exist. */
export function scriptedFiles(list: Scripted[]): Record<string, string | null> {
  return {
    [SCRIPTED_FILE]: list.length ? writeScriptedModel(list) : null,
    [EFFECTS_FILE]: fileFor(list.filter((s) => s.kind === "effect")),
    [TRIGGERS_FILE]: fileFor(list.filter((s) => s.kind === "trigger")),
  };
}

/** How the menus offer them. */
export function catalogEntries(list: Scripted[]): CatalogEntry[] {
  return list.map((s) => {
    const base = { key: s.id, label: s.label || s.id, kind: s.kind, group: SCRIPTED_GROUP, scope: "any" as const, help: s.help };
    return s.params.length
      ? { ...base, fields: s.params.map((p) => ({ key: p, label: p.replace(/_/g, " ").toLowerCase(), type: "text" as const, default: "" })) }
      : { ...base, value: "bool" as const, default: "yes" };
  });
}

/** Problems with the pieces, in plain words. */
export function checkScripted(list: Scripted[]): { id: string; level: "error" | "warning"; message: string }[] {
  const out: { id: string; level: "error" | "warning"; message: string }[] = [];
  const seen = new Set<string>();
  for (const s of list) {
    if (seen.has(s.id)) out.push({ id: s.id, level: "error", message: `Two pieces are called ${s.id}.` });
    seen.add(s.id);
    const used = new Set([...s.body.matchAll(/\$([A-Za-z0-9_]+)\$/g)].map((m) => m[1]));
    for (const u of used) if (!s.params.includes(u)) out.push({ id: s.id, level: "error", message: `$${u}$ is used inside but is not one of its blanks.` });
    for (const p of s.params) if (!used.has(p)) out.push({ id: s.id, level: "warning", message: `The blank ${p} is never used inside.` });
    if (!s.body.trim()) out.push({ id: s.id, level: "warning", message: "It does nothing yet." });
    let depth = 0;
    for (const ch of s.body) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
    if (depth !== 0) out.push({ id: s.id, level: "error", message: "The braces { } do not match." });
    if (s.kind === "effect" && /^\s*(has_|is_)\w+\s*=/m.test(s.body)) out.push({ id: s.id, level: "warning", message: "This looks like a condition inside an effect. Put conditions in an 'only when' block." });
  }
  return out;
}

export const STARTERS: Omit<Scripted, "id">[] = [
  { kind: "effect", label: "Industry boost", help: "Gives a country extra political power and stability.", params: ["POWER"], body: "add_political_power = $POWER$\nadd_stability = 0.05" },
  { kind: "effect", label: "War footing", help: "Raises war support and adds an idea of your choice.", params: ["IDEA"], body: "add_war_support = 0.1\nadd_ideas = $IDEA$" },
  { kind: "trigger", label: "Is a major power", help: "True for a country with many factories.", params: [], body: "num_of_factories > 40" },
  { kind: "trigger", label: "At war and in a faction", help: "True when at war and in a faction.", params: [], body: "has_war = yes\nis_in_faction = yes" },
];

/** Where a piece is used in the rest of the mod. */
export function usesOf(id: string, files: Map<string, string>): string[] {
  const re = new RegExp(`(^|[^A-Za-z0-9_])${id}\\s*=`);
  const out: string[] = [];
  for (const [rel, t] of files) {
    if (rel === EFFECTS_FILE || rel === TRIGGERS_FILE || rel === SCRIPTED_FILE || !rel.endsWith(".txt")) continue;
    if (re.test(t)) out.push(rel);
  }
  return out;
}
