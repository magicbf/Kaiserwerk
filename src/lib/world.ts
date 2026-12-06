// The world as the game would load it with the open mod: vanilla map data with the mod's
// state files laid on top (a mod file replaces the vanilla file with the same path).
import { useMemo } from "react";
import { parseStateFile } from "../../shared/hoi4";
import { parseLocalisation } from "../../shared/script";
import type { MapMeta, StateInfo } from "../../shared/types";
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
    return overlayStates(map.meta, modFilesUnder(project, "history/states/"), loc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, project.mod, revision]);
}
