import { describe, expect, it } from "vitest";
import { addTraitAt, blankMio, parseMios, placeTraits, removeTrait, writeMios } from "../shared/mio.ts";

const SRC = `AFG_khyber = {
	include = generic_infantry_equipment_organization
	equipment_type = { infantry_equipment }
	research_categories = { infantry_weapons }
	allowed = { tag = AFG }
	available = { AFG = { has_country_flag = x } }
	tree_header_text = { text = "Design" x = 3 }
	initial_trait = {
		limit_to_equipment_type = { infantry_equipment }
		production_bonus = { production_cost_factor = -0.1 }
	}
	trait = {
		token = cost_1
		icon = GFX_a
		equipment_bonus = { reliability = -0.05 }
		production_bonus = { production_cost_factor = -0.1 }
		position = { x=0 y=0 }
		special_trait_background = yes
	}
	trait = {
		token = cost_2
		icon = GFX_b
		any_parent = { cost_1 }
		relative_position_id = cost_1
		position = { x=1 y=1 }
	}
}`;

describe("mio", () => {
  const [m] = parseMios(SRC);
  it("reads", () => {
    expect(m).toMatchObject({ id: "AFG_khyber", include: "generic_infantry_equipment_organization", equipmentTypes: ["infantry_equipment"] });
    expect(m.allowed).toContain("tag = AFG");
    expect(m.traits.map((t) => t.token)).toEqual(["cost_1", "cost_2"]);
    expect(m.traits[0]).toMatchObject({ special: true, icon: "GFX_a" });
    expect(m.traits[0].production).toContain("production_cost_factor = -0.1");
    expect(m.traits[1]).toMatchObject({ parents: ["cost_1"], rel: "cost_1", x: 1, y: 1 });
    expect(m.extra).toContain("tree_header_text");
    expect(m.initial?.production).toContain("-0.1");
  });
  it("round trips", () => {
    const b = parseMios(writeMios([m]))[0];
    expect(b.traits).toEqual(m.traits);
    expect(b.extra).toBe(m.extra);
    expect(b.initial).toEqual(m.initial);
    expect(b.available).toBe(m.available);
  });
  it("places, adds and removes traits", () => {
    expect(placeTraits(m.traits).get("cost_2")).toEqual({ x: 1, y: 1 });
    const t = addTraitAt(m, "cost_3", 1, 2, ["cost_2"]);
    expect(placeTraits(t).get("cost_3")).toEqual({ x: 1, y: 2 });
    const without = removeTrait({ ...m, traits: t }, "cost_2");
    expect(without.find((x) => x.token === "cost_3")).toMatchObject({ rel: "", x: 1, y: 2 });
    expect(blankMio("kw_x").traits).toEqual([]);
  });
});
