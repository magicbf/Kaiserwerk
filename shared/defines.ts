// Game rules ("defines"): the numbers behind the game, read from the game's own common/defines files,
// with your changes written as a small override file that loads after the game's.
export const DEFINES_DIR = "common/defines";
export const OVERRIDE_FILE = "common/defines/kaiserwerk_defines.lua";

export interface Define {
  /** group, e.g. NProduction */
  ns: string;
  key: string;
  /** the value as written: 1.5, "1936.1.1.12", true */
  raw: string;
  kind: "number" | "string" | "bool";
  /** the note the game's authors left next to it */
  note: string;
}
export const idOf = (d: { ns: string; key: string }) => `${d.ns}.${d.key}`;

function kindOf(raw: string): Define["kind"] | null {
  if (/^-?\d+(\.\d+)?$/.test(raw)) return "number";
  if (/^"[^"]*"$/.test(raw)) return "string";
  if (raw === "true" || raw === "false") return "bool";
  return null;
}

/** Read the nested tables of a game defines file. Lists and anything not a plain value are skipped. */
export function parseDefines(src: string): Define[] {
  const out: Define[] = [];
  let ns = "";
  let depth = 0;
  let pending = "";
  for (const line0 of src.split(/\r?\n/)) {
    const cm = line0.indexOf("--");
    const code = (cm >= 0 ? line0.slice(0, cm) : line0).trim();
    const comment = cm >= 0 ? line0.slice(cm + 2).trim() : "";
    if (!code) {
      pending = comment ? (pending ? `${pending} ${comment}` : comment) : "";
      continue;
    }
    const open = /^([A-Za-z_]\w*)\s*=\s*\{\s*(\},?)?$/.exec(code);
    if (open && depth <= 1) {
      if (!open[2]) {
        depth++;
        if (depth === 2) ns = open[1];
      }
      pending = "";
      continue;
    }
    const kv = /^([A-Za-z_]\w*)\s*=\s*(-?[\d.]+|"[^"]*"|true|false)\s*,?$/.exec(code);
    if (kv && depth === 2) {
      const kind = kindOf(kv[2]);
      if (kind) out.push({ ns, key: kv[1], raw: kv[2], kind, note: comment || pending });
      pending = "";
      continue;
    }
    for (const ch of code) {
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
    }
    if (depth < 2) ns = depth === 1 ? ns : "";
    pending = "";
  }
  return out;
}

/** Our own override file: `NDefines.NGroup.KEY = value` lines. */
export function parseOverrides(src: string | null): Map<string, string> {
  const m = new Map<string, string>();
  for (const line of (src ?? "").split(/\r?\n/)) {
    const r = /^\s*NDefines\.(\w+)\.(\w+)\s*=\s*(-?[\d.]+|"[^"]*"|true|false)\s*(--.*)?$/.exec(line);
    if (r) m.set(`${r[1]}.${r[2]}`, r[3]);
  }
  return m;
}
export function writeOverrides(m: Map<string, string>): string | null {
  if (!m.size) return null;
  const lines = [...m].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `NDefines.${k} = ${v}`);
  return `-- Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\n${lines.join("\n")}\n`;
}

/** A readable name for a define: BASE_FACTORY_SPEED -> Base factory speed. */
export const humanise = (key: string) => key.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
export const nsLabel = (ns: string) => ns.replace(/^N/, "").replace(/([a-z])([A-Z])/g, "$1 $2");

export const TOPICS: { label: string; re: RegExp }[] = [
  { label: "Research", re: /research|tech|doctrine/i },
  { label: "Production", re: /produc|factory|factories|industr|construction/i },
  { label: "Manpower", re: /manpower|recruit|conscription/i },
  { label: "Stability and war support", re: /stability|war_support|political_power|popularity/i },
  { label: "Supply", re: /supply|railway|logistic|attrition/i },
  { label: "Land combat", re: /combat|org|entrench|terrain|breakthrough|width|dig_in/i },
  { label: "Navy", re: /navy|naval|convoy|ship/i },
  { label: "Air", re: /air|airbase|plane|fighter/i },
  { label: "Diplomacy", re: /diplo|faction|guarantee|puppet|autonomy|opinion|tension/i },
  { label: "Occupation", re: /occupation|resistance|compliance|garrison/i },
  { label: "AI", re: /^NAI\b|\bai_/i },
  { label: "Time", re: /date|speed|year|day|hour/i },
];

export function matchTopic(d: Define, re: RegExp): boolean {
  return re.test(d.key) || re.test(d.ns) || re.test(d.note);
}

/** Multiply a number kept as text, keeping it tidy. */
export function scaleRaw(raw: string, factor: number): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  const v = n * factor;
  return String(Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 1000) / 1000);
}
