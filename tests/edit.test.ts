import { describe, expect, it } from "vitest";
import { addEntry, getItems, removeEntries, setItems, setValue } from "../shared/edit";

const STATE = `﻿state={
\tid=1
\tname="STATE_1" # Corsica
\tmanpower = 322900
\t
\tstate_category = town

\thistory={
\t\towner = FRA
\t\tvictory_points = { 3838 1 }
\t\tbuildings = {
\t\t\tinfrastructure = 2
\t\t\t3838 = {
\t\t\t\tnaval_base = 3
\t\t\t}
\t\t}
\t\tadd_core_of = COR
\t\tadd_core_of = FRA
\t\t1939.1.1 = {
\t\t\towner = ITA # keep me
\t\t}
\t}

\tprovinces={
\t\t3838 9851 11804 
\t}

\tlocal_supplies=0.0 
}
`;

describe("lossless editing", () => {
  it("changes only the edited value", () => {
    const out = setValue(STATE, ["state", "history", "owner"], "GER");
    expect(out).toBe(STATE.replace("owner = FRA", "owner = GER"));
  });
  it("keeps comments and dated history blocks", () => {
    let out = setValue(STATE, ["state", "manpower"], 400000);
    out = removeEntries(out, ["state", "history"], "add_core_of", (n) => n.value.kind === "scalar" && n.value.text === "COR");
    expect(out).toContain('name="STATE_1" # Corsica');
    expect(out).toContain("owner = ITA # keep me");
    expect(out).toContain("manpower = 400000");
    expect(out).not.toContain("add_core_of = COR");
    expect(out).toContain("\t\tadd_core_of = FRA\n");
  });
  it("adds entries with matching indentation and creates blocks", () => {
    let out = addEntry(STATE, ["state", "history"], "add_core_of", "GER");
    expect(out).toContain("\t\tadd_core_of = FRA\n\t\t1939.1.1");
    expect(out).toContain("\t\tadd_core_of = GER\n\t}");
    out = setValue(out, ["state", "resources", "steel"], 12);
    expect(out).toMatch(/\tresources = \{\n\t\tsteel = 12\n\t\}\n\}/);
    out = setValue(out, ["state", "history", "buildings", "arms_factory"], 2);
    expect(out).toContain("\t\t\tarms_factory = 2\n\t\t}");
  });
  it("rewrites list items", () => {
    const out = setItems(STATE, ["state", "provinces"], [3838, 9851]);
    expect(getItems(out, ["state", "provinces"])).toEqual(["3838", "9851"]);
    expect(out).toContain("local_supplies=0.0");
  });
  it("removes entries sharing a line", () => {
    const src = "a = { x = 1 y = 2 z = 3 }\n";
    expect(removeEntries(src, ["a"], "y")).toBe("a = { x = 1 z = 3 }\n");
  });
});
