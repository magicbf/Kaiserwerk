import { describe, expect, it } from "vitest";
import { appendBlock, newLine, nextVariant, parseEquipment, removeEquipment, setResource, setStat } from "../shared/equipment.ts";

const GAME = `equipments = {
	infantry_equipment = {
		year = 1936
		is_archetype = yes
		picture = archetype_infantry_equipment
		is_buildable = no
		type = infantry
		reliability = 0.9
		soft_attack = 3
		build_cost_ic = 0.43
		resources = { steel = 2 }
	}
	infantry_equipment_1 = {
		year = 1936
		archetype = infantry_equipment
		parent = infantry_equipment_0
		soft_attack = 6
		build_cost_ic = 0.50
	}
}`;

describe("equipment", () => {
  const all = parseEquipment(GAME);
  it("reads archetypes, variants and numbers", () => {
    expect(all.map((e) => e.id)).toEqual(["infantry_equipment", "infantry_equipment_1"]);
    expect(all[0]).toMatchObject({ isArchetype: true, type: "infantry", stats: { soft_attack: 3, reliability: 0.9 }, resources: { steel: 2 } });
    expect(all[1]).toMatchObject({ archetype: "infantry_equipment", stats: { soft_attack: 6 } });
  });
  it("makes a new line that parses back and edits in place", () => {
    let src = appendBlock("", newLine(all[0], all[1], "kw_rifle"));
    const mine = parseEquipment(src);
    expect(mine.map((e) => e.id)).toEqual(["kw_rifle", "kw_rifle_1"]);
    expect(mine[0]).toMatchObject({ isArchetype: true, type: "infantry" });
    expect(mine[1]).toMatchObject({ archetype: "kw_rifle", year: 1936, stats: { soft_attack: 6 } });
    src = setStat(src, "kw_rifle_1", "soft_attack", 9);
    src = setStat(src, "kw_rifle_1", "defense", 12);
    src = setResource(src, "kw_rifle", "steel", 5);
    const again = parseEquipment(src);
    expect(again[1].stats).toMatchObject({ soft_attack: 9, defense: 12 });
    expect(again[0].resources.steel).toBe(5);
  });
  it("adds a better version and removes", () => {
    let src = appendBlock("", newLine(all[0], all[1], "kw_rifle"));
    const mine = parseEquipment(src);
    src = appendBlock(src, nextVariant(mine, mine[1]));
    const v = parseEquipment(src);
    expect(v.map((e) => e.id)).toEqual(["kw_rifle", "kw_rifle_1", "kw_rifle_2"]);
    expect(v[2]).toMatchObject({ parent: "kw_rifle_1", year: 1939 });
    expect(parseEquipment(removeEquipment(src, ["kw_rifle_2"])).map((e) => e.id)).toEqual(["kw_rifle", "kw_rifle_1"]);
  });
});
