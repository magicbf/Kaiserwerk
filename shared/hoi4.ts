// HOI4 file readers shared by the UI and the dev bridge (the Rust core has the same logic in map.rs).
import { getAll, getBlock, getNum, getStr, isBlock, items, parse, type Block } from "./script.ts";
import type { StateInfo } from "./types.ts";

function numMap(b: Block | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!b) return out;
  for (const e of b.entries) if (e.key && typeof e.value === "string" && !/^\d+$/.test(e.key)) out[e.key] = Number(e.value);
  return out;
}

/** Parse one history/states file. `file` is its game-relative path. */
export function parseStateFile(text: string, file: string, loc: (key: string) => string | undefined): StateInfo[] {
  const states: StateInfo[] = [];
  const root = parse(text);
  for (const sv of getAll(root, "state")) {
    if (!isBlock(sv)) continue;
    const id = getNum(sv, "id");
    if (id === undefined) continue;
    const hist = getBlock(sv, "history");
    const locKey = getStr(sv, "name") ?? `STATE_${id}`;
    const vps: [number, number][] = [];
    for (const v of getAll(hist, "victory_points")) {
      if (isBlock(v)) {
        const n = items(v).map(Number);
        for (let i = 0; i + 1 < n.length; i += 2) vps.push([n[i], n[i + 1]]);
      }
    }
    const buildingsBlock = getBlock(hist, "buildings");
    const provinceBuildings: Record<string, Record<string, number>> = {};
    for (const e of buildingsBlock?.entries ?? []) {
      if (e.key && /^\d+$/.test(e.key) && isBlock(e.value)) provinceBuildings[e.key] = numMap(e.value);
    }
    states.push({
      id,
      name: loc(locKey) ?? locKey,
      locKey,
      file,
      owner: getStr(hist, "owner") ?? null,
      controller: getStr(hist, "controller") ?? null,
      cores: getAll(hist, "add_core_of").filter((x): x is string => typeof x === "string"),
      claims: getAll(hist, "add_claim_by").filter((x): x is string => typeof x === "string"),
      manpower: getNum(sv, "manpower") ?? 0,
      category: getStr(sv, "state_category") ?? null,
      provinces: items(getBlock(sv, "provinces")).map(Number),
      victoryPoints: vps,
      buildings: numMap(buildingsBlock),
      provinceBuildings,
      resources: numMap(getBlock(sv, "resources")),
      impassable: getStr(sv, "impassable") === "yes",
    });
  }
  return states;
}
