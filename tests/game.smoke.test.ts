// Smoke test against a real HOI4 install. Skipped when no install is found.
// Read-only: it never writes to the game folder.
import { describe, expect, it } from "vitest";
import { detectInstalls } from "../devbridge/detect.ts";
import { readGameInfo } from "../devbridge/gameinfo.ts";
import { buildMap } from "../devbridge/map.ts";

const install = detectInstalls().installs[0];

describe.skipIf(!install)("real game install", () => {
  it("reads version, DLCs and playset", () => {
    const gi = readGameInfo(install.path);
    console.log(install, gi.dlcs.length, "dlcs;", gi.playset?.name, gi.playset?.mods.filter((m) => m.enabled).map((m) => m.name), gi.counts);
    expect(gi.dlcs.length).toBeGreaterThan(0);
  });
  it("builds the province raster and states", () => {
    const { meta, raster } = buildMap(install.path);
    let zero = 0;
    for (const v of raster.ids) if (!v) zero++;
    console.log(meta.width, meta.height, meta.provinces.length, "provinces", meta.states.length, "states", meta.countries.length, "countries", meta.strategicRegions.length, "regions", meta.buildMs, "ms", "unmapped px", zero);
    console.log(meta.states[0], meta.countries.find((c) => c.tag === "GER"));
    console.log("land provinces without state:", meta.provinces.filter((p) => p.kind === "land" && !p.state).length);
    expect(meta.provinces.length).toBeGreaterThan(10000);
    expect(zero).toBe(0);
  }, 120_000);
});
