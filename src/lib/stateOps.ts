// Edits to states, applied to the open mod as single undo steps. The base text of each file
// is the mod's copy when there is one, otherwise the game's own file (read only, never written).
import { useCallback } from "react";

// Edits run one after another, so each one reads the text the previous one produced
// (reading a game file is async, and two quick edits must not both start from the original).
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}
import * as se from "../../shared/stateEdit";
import type { MapMeta, StateInfo } from "../../shared/types";
import { useProject } from "./project";

// The replace folder lets these names override the game's own keys as well as add new ones.
export const STATE_LOC_FILE = "localisation/english/replace/kaiserwerk_states_l_english.yml";

export const STATE_CATEGORIES = ["wasteland", "enclave", "tiny_island", "pastoral", "small_island", "rural", "town", "large_town", "city", "large_city", "metropolis", "megalopolis"];
export const STATE_BUILDINGS = [
  "infrastructure",
  "industrial_complex",
  "arms_factory",
  "dockyard",
  "air_base",
  "anti_air_building",
  "radar_station",
  "synthetic_refinery",
  "fuel_silo",
  "rocket_site",
  "nuclear_reactor",
];
export const RESOURCES = ["oil", "aluminium", "rubber", "tungsten", "steel", "chromium"];

export function useStateOps(world: MapMeta | null) {
  const p = useProject();

  const edit = useCallback(
    (s: StateInfo, label: string, fn: (t: string) => string) =>
      serial(async () => {
        const base = await p.effective(s.file);
        const next = fn(base);
        if (next !== base) p.apply(label, { [s.file]: next });
      }),
    [p],
  );

  const rename = useCallback(
    async (s: StateInfo, name: string) => serial(async () => {
      const loc = p.current(STATE_LOC_FILE) ?? "";
      p.apply(`Rename ${s.name} to ${name}`, { [STATE_LOC_FILE]: se.setLocKey(loc, "english", s.locKey || `STATE_${s.id}`, name) });
    }),
    [p],
  );

  /** Move provinces into a state, taking victory points and province buildings along. One undo step. */
  const moveProvinces = useCallback(
    (pids: number[], to: StateInfo) => serial(async () => {
      if (!world) return;
      const byId = new Map(world.states.map((s) => [s.id, s]));
      const stateOf = new Map<number, number>();
      for (const s of world.states) for (const pid of s.provinces) stateOf.set(pid, s.id);
      const texts = new Map<string, string>();
      const get = async (s: StateInfo) => texts.get(s.file) ?? (await p.effective(s.file));
      let moved = 0;
      for (const pid of pids) {
        const fromId = stateOf.get(pid);
        if (fromId === undefined || fromId === to.id) continue;
        const from = byId.get(fromId)!;
        const r = se.takeProvince(await get(from), pid);
        texts.set(from.file, r.text);
        texts.set(to.file, se.putProvince(await get(to), pid, r.vp, r.buildings));
        moved++;
      }
      if (!moved) return;
      p.apply(moved === 1 ? `Move province ${pids[0]} to ${to.name}` : `Move ${moved} provinces to ${to.name}`, Object.fromEntries(texts));
    }),
    [p, world],
  );

  /** Create a new state from provinces (taken out of their current states). Returns the new id. */
  const newState = useCallback(
    (pids: number[], name: string): Promise<number | null> => serial(async () => {
      if (!world || !pids.length) return null;
      const id = world.states.reduce((m, s) => Math.max(m, s.id), 0) + 1;
      const stateOf = new Map<number, StateInfo>();
      for (const s of world.states) for (const pid of s.provinces) stateOf.set(pid, s);
      const first = stateOf.get(pids[0]);
      const texts = new Map<string, string>();
      let fresh = se.newStateFile(id, first?.owner ?? null, [], first?.category ?? "rural", 1000);
      for (const pid of pids) {
        const from = stateOf.get(pid);
        if (!from) continue;
        const r = se.takeProvince(texts.get(from.file) ?? (await p.effective(from.file)), pid);
        texts.set(from.file, r.text);
        fresh = se.putProvince(fresh, pid, r.vp, r.buildings);
      }
      if (first) fresh = se.setCores(fresh, [...(first.owner ? [first.owner] : []), ...first.cores]);
      const safe = name.replace(/[^A-Za-z0-9 _-]/g, "").trim() || "New state";
      texts.set(`history/states/${id}-${safe}.txt`, fresh);
      texts.set(STATE_LOC_FILE, se.setLocKey(p.current(STATE_LOC_FILE) ?? "", "english", `STATE_${id}`, name || "New state"));
      p.apply(`Create state ${name || id}`, Object.fromEntries(texts));
      return id;
    }),
    [p, world],
  );

  const setVictoryPoints = useCallback(
    async (s: StateInfo, pid: number, value: number) => edit(s, `Victory points in ${pid}: ${value}`, (t) => se.setVictoryPoints(t, pid, value)),
    [edit],
  );

  return { edit, rename, moveProvinces, newState, setVictoryPoints };
}
