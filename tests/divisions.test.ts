import { describe, expect, it } from "vitest";
import { oobNames, parseSubUnits, parseTemplates, removeTemplate, templateRefs, templateStats, upsertTemplate, writeTemplate } from "../shared/divisions.ts";

const oob = `division_template = {
	name = "Infanterie-Division"

	division_names_group = GER_Inf_01

	regiments = {
		infantry = { x = 0 y = 0 }
		infantry = { x = 0 y = 1 }
	}
	support = {
		engineer = { x = 0 y = 0 }
	}
	priority = 2
}

division_template = {
	name = "Panzer"
	regiments = { light_armor = { x = 0 y = 0 } }
}

units = {
	division = { name = "1. Div" location = 1 division_template = "Infanterie-Division" }
}
`;
const units = `sub_units = {
	infantry = {
		abbreviation = "INF"
		map_icon_category = infantry
		type = { infantry }
		group = infantry
		combat_width = 2
		max_strength = 25
		max_organisation = 60
		manpower = 1000
		need = { infantry_equipment = 100 }
	}
	engineer = {
		abbreviation = "ENG"
		type = { infantry support }
		combat_width = 0
		manpower = 300
		max_organisation = 20
	}
}`;

describe("divisions", () => {
  it("parses templates with extras", () => {
    const t = parseTemplates(oob);
    expect(t.map((x) => x.name)).toEqual(["Infanterie-Division", "Panzer"]);
    expect(t[0].regiments.length).toBe(2);
    expect(t[0].support[0].unit).toBe("engineer");
    expect(t[0].namesGroup).toBe("GER_Inf_01");
    expect(t[0].extra).toBe("priority = 2");
  });
  it("upsert replaces and appends", () => {
    const t = parseTemplates(oob)[1];
    t.regiments.push({ unit: "motorized", x: 1, y: 0 });
    const next = upsertTemplate(oob, t);
    expect(parseTemplates(next)[1].regiments.length).toBe(2);
    expect(parseTemplates(next)[0].extra).toBe("priority = 2");
    expect(next).toContain("units = {");
    const added = upsertTemplate(oob, { name: "New", namesGroup: "", regiments: [{ unit: "infantry", x: 0, y: 0 }], support: [], extra: "" });
    expect(parseTemplates(added).map((x) => x.name)).toEqual(["Infanterie-Division", "Panzer", "New"]);
    const renamed = upsertTemplate(oob, { ...parseTemplates(oob)[0], name: "Renamed" }, "Infanterie-Division");
    expect(parseTemplates(renamed)[0].name).toBe("Renamed");
  });
  it("removes and counts references", () => {
    expect(templateRefs(oob, "Infanterie-Division")).toBe(1);
    const next = removeTemplate(oob, "Panzer");
    expect(parseTemplates(next).map((x) => x.name)).toEqual(["Infanterie-Division"]);
    expect(next).toContain("units = {");
  });
  it("round-trips write", () => {
    const t = parseTemplates(oob)[0];
    expect(parseTemplates(writeTemplate(t))[0]).toEqual(t);
  });
  it("units and stats", () => {
    const u = parseSubUnits(units);
    expect(u.find((x) => x.id === "engineer")!.support).toBe(true);
    expect(u.find((x) => x.id === "infantry")!.need.infantry_equipment).toBe(100);
    const s = templateStats(parseTemplates(oob)[0], new Map(u.map((x) => [x.id, x])));
    expect(s).toMatchObject({ manpower: 2300, width: 4, org: 60, battalions: 2, cols: 1, rows: 2 });
  });
  it("finds oobs", () => {
    expect(oobNames('set_oob = "GER_1936"\n if = { set_oob = "GER_1936_nsb" }')).toEqual(["GER_1936", "GER_1936_nsb"]);
  });
});
