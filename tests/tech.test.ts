import fs from "node:fs";
import { describe, expect, it } from "vitest";
import * as tx from "../shared/tech.ts";

const SRC = `technologies = {

	@1936 = 2
	@1938 = 4

	tech_a = {
		enable_equipments = {
			gun_1
		}
		path = {
			leads_to_tech = tech_b
			research_cost_coeff = 1
		}
		research_cost = 1.5 # cheap
		start_year = 1936
		folder = {
			name = infantry_folder
			position = { x = 0 y = @1936 }
		}
		categories = {
			infantry_weapons
		}
		ai_will_do = {
			factor = 1
		}
	}

	tech_b = {
		category_light_infantry = {
			soft_attack = 0.05
		}
		XOR = { tech_c }
		research_cost = 2
		start_year = 1938
		folder = {
			name = infantry_folder
			position = { x = 2 y = @1938 }
		}
	}

	tech_c = {
		dependencies = { tech_a = 1 }
		folder = {
			name = infantry_folder
			position = { x = 4 y = 4 }
		}
	}
}
`;

describe("technologies", () => {
  it("parses fields, constants and bonuses", () => {
    const f = tx.parseTechFile(SRC);
    expect(f.vars).toEqual({ "@1936": 2, "@1938": 4 });
    const [a, b, c] = f.techs;
    expect(a).toMatchObject({ id: "tech_a", cost: 1.5, startYear: 1936, equipments: ["gun_1"], categories: ["infantry_weapons"], paths: [{ to: "tech_b", coeff: 1 }] });
    expect(a.folders).toEqual([{ name: "infantry_folder", x: 0, y: 2, yRaw: "@1936" }]);
    expect(a.aiWillDo).toBe("factor = 1");
    expect(b.bonuses).toBe("category_light_infantry = {\n\tsoft_attack = 0.05\n}");
    expect(b.xor).toEqual(["tech_c"]);
    expect(c.dependencies).toEqual(["tech_a"]);
  });
  it("moves a tech and keeps the year constant", () => {
    const t = tx.setTechPosition(SRC, "tech_b", "infantry_folder", 3, tx.yValue(2, tx.parseTechFile(SRC).vars));
    expect(t).toContain("position = { x = 3 y = @1936 }");
    expect(t).toContain("# cheap");
    expect(t.split("\n").length).toBe(SRC.split("\n").length);
  });
  it("edits lists, paths and bonuses", () => {
    let t = tx.setTechValue(SRC, "tech_a", "research_cost", 3);
    t = tx.setPaths(t, "tech_a", [{ to: "tech_b", coeff: 1 }, { to: "tech_c", coeff: 2 }]);
    t = tx.setTechList(t, "tech_b", "XOR", []);
    t = tx.setBonuses(t, "tech_b", "category_cavalry = {\n\tsoft_attack = 0.1\n}");
    const [a, b] = tx.parseTechFile(t).techs;
    expect(a.cost).toBe(3);
    expect(a.paths.map((p) => p.to)).toEqual(["tech_b", "tech_c"]);
    expect(b.xor).toEqual([]);
    expect(b.bonuses).toBe("category_cavalry = {\n\tsoft_attack = 0.1\n}");
    expect(t).toContain("# cheap");
  });
  it("appends a path right after the existing one", () => {
    const t = tx.setPaths(SRC, "tech_a", [{ to: "tech_b", coeff: 1 }, { to: "tech_c", coeff: 1 }]);
    const lines = t.split("\n");
    const i = lines.findIndex((l) => l.includes("leads_to_tech = tech_c"));
    expect(lines[i - 4]).toContain("leads_to_tech = tech_b");
    expect(lines.length).toBe(SRC.split("\n").length + 4);
  });
  it("adds and removes techs with their links", () => {
    let t = tx.addTech(SRC, "tech_d", tx.newTechText({ id: "tech_d", folder: "infantry_folder", x: 6, y: "@1938" }));
    expect(tx.parseTechFile(t).techs.map((x) => x.id)).toEqual(["tech_a", "tech_b", "tech_c", "tech_d"]);
    t = tx.removeTech(t, "tech_c");
    const ts = tx.parseTechFile(t).techs;
    expect(ts.map((x) => x.id)).toEqual(["tech_a", "tech_b", "tech_d"]);
    expect(ts[1].xor).toEqual([]);
    expect(tx.parseTechFile(tx.removeTech(t, "tech_b")).techs[0].paths).toEqual([]);
  });
  const G = "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
  it.runIf(fs.existsSync(G))("reads the real infantry techs and folders (read only)", () => {
    const f = tx.parseTechFile(fs.readFileSync(`${G}/common/technologies/infantry.txt`, "utf8"));
    const w = f.techs.find((x) => x.id === "infantry_weapons1")!;
    expect(w.folders[0]).toMatchObject({ name: "infantry_folder", x: 0, y: 2 });
    expect(w.paths[0].to).toBe("infantry_weapons2");
    const tags = fs.readFileSync(`${G}/common/technology_tags/00_technology.txt`, "utf8");
    expect(tx.parseFolders(tags).map((x) => x.name)).toContain("infantry_folder");
    expect(tx.parseCategories(tags)).toContain("infantry_weapons");
  });
});
