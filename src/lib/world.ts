// The world as the game would load it with the open mod: vanilla map data with the mod's
// state files laid on top (a mod file replaces the vanilla file with the same path).
import { useMemo } from "react";
import { parseStateFile } from "../../shared/hoi4";
import { get, parse, parseColor, parseLocalisation } from "../../shared/script";
import type { CountryInfo, MapMeta, StateInfo } from "../../shared/types";
import { modFilesUnder, useProject } from "./project";
import { useApp } from "./store";

export function overlayStates(base: MapMeta, modStateFiles: Map<string, string>, modLoc: Map<string, string> = new Map()): MapMeta {
  if (!modStateFiles.size && !modLoc.size) return base;
  const nameOf = new Map(base.states.map((s) => [s.locKey, s.name]));
  for (const [k, v] of modLoc) nameOf.set(k, v);
  const overridden = new Set(modStateFiles.keys());
  const added: StateInfo[] = [];
  for (const [rel, text] of modStateFiles) added.push(...parseStateFile(text, rel, (k) => nameOf.get(k)));
  const addedIds = new Set(added.map((s) => s.id));
  const kept = base.states.filter((s) => !overridden.has(s.file) && !addedIds.has(s.id)).map((s) => (modLoc.has(s.locKey) ? { ...s, name: modLoc.get(s.locKey)! } : s));
  const states = [...kept, ...added].sort((a, b) => a.id - b.id);
  const stateOf = new Map<number, number>();
  for (const s of states) for (const p of s.provinces) stateOf.set(p, s.id);
  const provinces = base.provinces.map((p) => {
    const st = stateOf.get(p.id) ?? 0;
    return st === p.state ? p : { ...p, state: st };
  });
  return { ...base, states, provinces };
}

/** Countries with the mod's tags, country files, colors.txt and names laid on top. */
export function overlayCountries(base: CountryInfo[], files: Map<string, string>, modLoc: Map<string, string>): CountryInfo[] {
  const byTag = new Map(base.map((c) => [c.tag, c]));
  const nameOf = (tag: string, fallback: string) => modLoc.get(tag) ?? modLoc.get(`${tag}_DEF`) ?? fallback;
  let changed = false;
  for (const [rel, text] of files) {
    if (!rel.startsWith("common/country_tags/")) continue;
    for (const e of parse(text).entries) {
      if (!e.key || !/^[A-Z][A-Z0-9]{2}$/.test(e.key) || typeof e.value !== "string") continue;
      const file = `common/${e.value}`;
      const color = parseColor(get(parse(files.get(file) ?? ""), "color")) ?? byTag.get(e.key)?.color ?? [128, 128, 128];
      byTag.set(e.key, { tag: e.key, name: nameOf(e.key, byTag.get(e.key)?.name ?? e.key), color, file });
      changed = true;
    }
  }
  const colors = files.get("common/countries/colors.txt");
  if (colors) {
    for (const e of parse(colors).entries) {
      const c = e.key && typeof e.value === "object" && !Array.isArray(e.value) ? parseColor(get(e.value as Parameters<typeof get>[0], "color")) : undefined;
      const cur = e.key ? byTag.get(e.key) : undefined;
      if (c && cur) {
        byTag.set(cur.tag, { ...cur, color: c });
        changed = true;
      }
    }
  }
  for (const c of byTag.values()) {
    const n = nameOf(c.tag, c.name);
    if (n !== c.name) {
      byTag.set(c.tag, { ...c, name: n });
      changed = true;
    }
  }
  return changed ? [...byTag.values()].sort((a, b) => a.tag.localeCompare(b.tag)) : base;
}

/** Effective map meta (vanilla + open mod). Null until the map has loaded. */
export function useWorld(): MapMeta | null {
  const { map } = useApp();
  const project = useProject();
  const { revision } = project;
  return useMemo(() => {
    if (!map) return null;
    if (!project.mod) return map.meta;
    const loc = new Map<string, string>();
    for (const [rel, text] of modFilesUnder(project, "localisation/")) if (/_l_english\.yml$/i.test(rel)) parseLocalisation(text, loc);
    const withStates = overlayStates(map.meta, modFilesUnder(project, "history/states/"), loc);
    const countries = overlayCountries(map.meta.countries, modFilesUnder(project, "common/"), loc);
    return countries === map.meta.countries ? withStates : { ...withStates, countries };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, project.mod, revision]);
}
