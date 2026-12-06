// Localisation lines, shared by the dev bridge and the UI. Mirrors src-tauri/src/loc.rs.
export interface LocEntry {
  key: string;
  value: string;
  /** game- or mod-relative path, forward slashes */
  file: string;
}
export interface LocSearch {
  total: number;
  entries: LocEntry[];
}

/** (key, value) pairs of one .yml file; values keep their escapes as written. */
export function parseLocLines(src: string): [string, string][] {
  const out: [string, string][] = [];
  for (const line of src.split(/\r?\n/)) {
    const l = line.replace(/^﻿/, "").trim();
    if (l.startsWith("#")) continue;
    const colon = l.indexOf(":");
    if (colon <= 0) continue;
    const key = l.slice(0, colon);
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) continue;
    const rest = l.slice(colon + 1);
    const a = rest.indexOf('"');
    const b = rest.lastIndexOf('"');
    if (a >= 0 && b > a) out.push([key, rest.slice(a + 1, b)]);
  }
  return out;
}

export function searchLoc(entries: LocEntry[], query: string, limit: number): LocSearch {
  const q = query.trim().toLowerCase();
  const exact: LocEntry[] = [];
  const hits: LocEntry[] = [];
  let total = 0;
  for (const e of entries) {
    const k = e.key.toLowerCase();
    if (!q || k.includes(q) || e.value.toLowerCase().includes(q)) {
      total++;
      if (k === q) exact.push(e);
      else if (hits.length < limit) hits.push(e);
    }
  }
  return { total, entries: [...exact, ...hits].slice(0, limit) };
}

/** Show a stored value as plain text (escapes undone). */
export const locToText = (raw: string) => raw.replace(/\\n/g, "\n").replace(/\\"/g, '"');

/** Remove a key's line from a localisation file. */
export function removeLocKey(text: string, key: string): string {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`^[ \\t]*${k}:\\d*[ \\t]*".*(\\r?\\n|$)`, "m"), "");
}
