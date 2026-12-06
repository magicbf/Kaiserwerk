import { describe, expect, it } from "vitest";
import * as se from "../shared/stateEdit.ts";
import { parseStateFile } from "../shared/hoi4.ts";

const SRC = `state={
	id=64
	name="STATE_64" # Brandenburg
	manpower = 2500000
	state_category = city

	history={
		owner = GER
		victory_points = { 6488 10 }
		buildings = {
			infrastructure = 4
			6488 = { naval_base = 1 }
		}
		add_core_of = GER
		1939.1.1 = { owner = POL }
	}

	provinces={
		6488 9500 11432 
	}
}
`;

describe("state edits", () => {
  it("edits scalars and lists losslessly", () => {
    let t = se.setOwner(SRC, "FRA");
    t = se.setManpower(t, 100);
    t = se.setCores(t, ["FRA", "GER"]);
    t = se.setClaims(t, ["POL"]);
    t = se.setBuilding(t, "industrial_complex", 3);
    t = se.setResource(t, "steel", 12);
    const s = parseStateFile(t, "x.txt", () => undefined)[0];
    expect(s.owner).toBe("FRA");
    expect(s.manpower).toBe(100);
    expect(s.cores.sort()).toEqual(["FRA", "GER"]);
    expect(s.claims).toEqual(["POL"]);
    expect(t).toContain("# Brandenburg");
    expect(t).toContain("1939.1.1 = { owner = POL }");
  });
  it("moves a province with its victory points and buildings", () => {
    const r = se.takeProvince(SRC, 6488);
    expect(r.vp).toBe(10);
    expect(r.buildings).toContain("naval_base");
    expect(se.getProvinces(r.text)).toEqual([9500, 11432]);
    expect(r.text).not.toContain("victory_points");
    const other = se.putProvince(se.newStateFile(900, "GER", [1]), 6488, r.vp, r.buildings);
    expect(se.getProvinces(other)).toEqual([1, 6488]);
    expect(other).toContain("victory_points = { 6488 10 }");
    const s = parseStateFile(other, "y.txt", () => undefined)[0];
    expect(s.id).toBe(900);
    expect(s.owner).toBe("GER");
  });
  it("sets localisation keys", () => {
    let l = se.setLocKey("", "english", "STATE_900", "Neu");
    l = se.setLocKey(l, "english", "STATE_900", 'Neu "Mark"');
    expect(l.match(/STATE_900/g)!.length).toBe(1);
    expect(l.startsWith("﻿l_english:")).toBe(true);
  });
});
