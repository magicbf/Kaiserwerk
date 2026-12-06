import { describe, expect, it } from "vitest";
import { joinBonuses, splitBonuses } from "../shared/bonuses.ts";

describe("bonuses", () => {
  const src = "land_reinforce_rate = 0.05\ncategory_light_infantry = {\n\tsoft_attack = 0.05\n\tdefense = 0.1\n}\nenable_subunits = { tank }\non_research_complete = {\n\tadd_political_power = 10\n}";
  it("splits rows, groups and the rest", () => {
    const b = splitBonuses(src);
    expect(b.rows).toEqual([{ key: "land_reinforce_rate", value: 0.05 }]);
    expect(b.groups[0].name).toBe("category_light_infantry");
    expect(b.groups[0].rows.length).toBe(2);
    expect(b.rest).toContain("enable_subunits");
    expect(b.rest).toContain("on_research_complete");
  });
  it("round-trips", () => {
    const b = splitBonuses(src);
    expect(splitBonuses(joinBonuses(b))).toEqual(b);
  });
  it("empty", () => {
    expect(joinBonuses(splitBonuses(""))).toBe("");
  });
});
