import { describe, expect, it } from "vitest";
import { addVanillaType, ideologyLoc, newGroup, parseIdeologies, removeVanillaType, writeIdeologies } from "../shared/ideologies.ts";

describe("ideologies", () => {
  it("round-trips a new group", () => {
    const g = { ...newGroup("kw_syn"), color: [10, 20, 30] as [number, number, number], types: ["kw_syn_a", "kw_syn_b"], canPuppet: false, warImpact: 0.5 };
    expect(parseIdeologies(writeIdeologies([g]))).toEqual([g]);
  });
  it("adds a sub-ideology to the game's group without touching the rest", () => {
    const v = "ideologies = {\n\tfascism = {\n\t\ttypes = {\n\t\t\tnazism = { }\n\t\t}\n\t\tcolor = { 1 2 3 } # keep\n\t}\n}\n";
    const a = addVanillaType(v, "fascism", "kw_new");
    expect(parseIdeologies(a)[0].types).toEqual(["nazism", "kw_new"]);
    expect(a).toContain("# keep");
    expect(parseIdeologies(removeVanillaType(a, "fascism", "kw_new"))[0].types).toEqual(["nazism"]);
  });
  it("writes the words", () => {
    const l = ideologyLoc("", newGroup("kw_x"), { name: "Syndicalism", types: { kw_x_ideology: "Syndicalist" } });
    expect(l).toContain('kw_x:0 "Syndicalism"');
    expect(l).toContain('kw_x_ideology_party:0 "Syndicalist Party"');
  });
});

describe("ideology words", () => {
  it("leaves the game's words alone for the game's own groups", () => {
    const g = { ...newGroup("fascism"), types: ["nazism", "kw_new"] };
    const l = ideologyLoc("", g, { name: "fascism", types: { kw_new: "New" } }, { group: false, types: ["kw_new"] });
    expect(l).toContain("kw_new:0");
    expect(l).not.toContain("nazism");
    expect(l).not.toContain("fascism:0");
  });
});
