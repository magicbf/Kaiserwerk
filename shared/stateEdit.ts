// State file edits built on the lossless editor. Every function takes the file text and
// returns the new text; only the touched values change.
import { addEntry, find, getItems, parseSpans, removeEntries, setItems, setValue, removeValue } from "./edit.ts";

const S = ["state"];
const H = ["state", "history"];

export const setOwner = (t: string, tag: string) => setValue(t, [...H, "owner"], tag);
export const setController = (t: string, tag: string | null) => (tag ? setValue(t, [...H, "controller"], tag) : removeValue(t, [...H, "controller"]));
export const setManpower = (t: string, n: number) => setValue(t, [...S, "manpower"], Math.max(0, Math.round(n)));
export const setCategory = (t: string, c: string) => setValue(t, [...S, "state_category"], c);

function setTagList(t: string, key: string, tags: string[]): string {
  const want = [...new Set(tags)];
  const has = (src: string) =>
    (find(parseSpans(src), H)?.value as { entries?: { key: string | null; value: { kind: string; text?: string } }[] } | undefined)?.entries
      ?.filter((e) => e.key === key && e.value.kind === "scalar")
      .map((e) => e.value.text!) ?? [];
  t = removeEntries(t, H, key, (n) => n.value.kind === "scalar" && !want.includes(n.value.text));
  const existing = has(t);
  for (const tag of want) if (!existing.includes(tag)) t = addEntry(t, H, key, tag);
  return t;
}
export const setCores = (t: string, tags: string[]) => setTagList(t, "add_core_of", tags);
export const setClaims = (t: string, tags: string[]) => setTagList(t, "add_claim_by", tags);

/** State-level building; 0 removes it. */
export function setBuilding(t: string, name: string, level: number): string {
  if (!level) return removeEntries(t, [...H, "buildings"], name);
  return setValue(t, [...H, "buildings", name], level);
}

/** Resource amount; 0 removes it. */
export function setResource(t: string, name: string, amount: number): string {
  if (!amount) return removeEntries(t, [...S, "resources"], name);
  return setValue(t, [...S, "resources", name], amount);
}

/** Victory points for one province; 0 removes them. */
export function setVictoryPoints(t: string, province: number, value: number): string {
  t = removeEntries(t, H, "victory_points", (n) => n.value.kind === "block" && n.value.entries[0]?.value.kind === "scalar" && (n.value.entries[0].value as { text: string }).text === String(province));
  if (value > 0) t = addEntry(t, H, "victory_points", `{ ${province} ${value} }`);
  return t;
}

export function getProvinces(t: string): number[] {
  return getItems(t, [...S, "provinces"]).map(Number);
}

/** Take a province out of a state, returning what travels with it (victory points, buildings). */
export function takeProvince(t: string, province: number): { text: string; vp: number; buildings: string | null } {
  const root = parseSpans(t);
  let vp = 0;
  const hist = find(root, H);
  if (hist?.value.kind === "block") {
    for (const e of hist.value.entries) {
      if (e.key === "victory_points" && e.value.kind === "block") {
        const it = e.value.entries.map((x) => (x.value.kind === "scalar" ? x.value.text : ""));
        if (it[0] === String(province)) vp = Number(it[1]) || 0;
      }
    }
  }
  const b = find(root, [...H, "buildings", String(province)]);
  const buildings = b && b.value.kind === "block" ? t.slice(b.value.open, b.value.e) : null;
  t = setItems(t, [...S, "provinces"], getProvinces(t).filter((p) => p !== province));
  if (vp) t = setVictoryPoints(t, province, 0);
  if (buildings) t = removeEntries(t, [...H, "buildings"], String(province));
  return { text: t, vp, buildings };
}

export function putProvince(t: string, province: number, vp: number, buildings: string | null): string {
  const list = getProvinces(t);
  if (!list.includes(province)) t = setItems(t, [...S, "provinces"], [...list, province]);
  if (vp) t = setVictoryPoints(t, province, vp);
  if (buildings) t = addEntry(t, [...H, "buildings"], String(province), buildings);
  return t;
}

/** A new, minimal state file. */
export function newStateFile(id: number, owner: string | null, provinces: number[], category = "rural", manpower = 1000): string {
  const lines = [
    "state={",
    `\tid=${id}`,
    `\tname="STATE_${id}"`,
    `\tmanpower = ${manpower}`,
    "",
    `\tstate_category = ${category}`,
    "",
    "\thistory={",
    ...(owner ? [`\t\towner = ${owner}`, `\t\tadd_core_of = ${owner}`] : []),
    "\t\tbuildings = {",
    "\t\t\tinfrastructure = 1",
    "\t\t}",
    "\t}",
    "",
    "\tprovinces={",
    `\t\t${provinces.join(" ")} `,
    "\t}",
    "}",
    "",
  ];
  return lines.join("\n");
}

/** Set a key in a Paradox localisation file (creating the file text if empty). */
export function setLocKey(text: string, lang: string, key: string, value: string): string {
  const header = `l_${lang}:`;
  if (!text.trim()) text = `﻿${header}\n`;
  if (!text.startsWith("﻿")) text = "﻿" + text;
  const esc = value.replace(/"/g, '\\"').replace(/\r?\n/g, "\\n");
  const line = ` ${key}:0 "${esc}"`;
  const re = new RegExp(`^\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\d*\\s*".*$`, "m");
  if (re.test(text)) return text.replace(re, () => line);
  return text.replace(/\s*$/, "") + "\n" + line + "\n";
}
