import fs from "node:fs";
import { describe, expect, it } from "vitest";
import * as fx from "../shared/focus.ts";

const SRC = `focus_tree = {
	id = test_tree
	country = { factor = 0 modifier = { add = 10 tag = TST } }
	focus = {
		id = A
		icon = GFX_a
		x = 5
		y = 0
		cost = 10 # ten weeks
		completion_reward = { add_political_power = 50 }
	}
	focus = {
		id = B
		icon = GFX_b
		prerequisite = { focus = A }
		mutually_exclusive = { focus = C }
		x = -1
		y = 1
		relative_position_id = A
		cost = 5
	}
	focus = {
		id = C
		prerequisite = { focus = A }
		x = 1
		y = 1
		relative_position_id = A
	}
}
`;

describe("focus trees", () => {
  it("parses and lays out", () => {
    const f = fx.parseFocusFile(SRC);
    expect(f.trees[0].country).toBe("TST");
    expect(f.trees[0].focuses.map((x) => x.id)).toEqual(["A", "B", "C"]);
    const pos = fx.layout(f.trees[0].focuses);
    expect(pos.get("B")).toEqual({ x: 4, y: 1 });
    expect(f.trees[0].focuses[0].reward).toBe("add_political_power = 50");
  });
  it("edits one focus without touching others", () => {
    let t = fx.setFocusPosition(SRC, "B", -2, 2);
    t = fx.setFocusValue(t, "A", "cost", 7);
    t = fx.setPrerequisites(t, "C", [["A", "B"]]);
    const f = fx.parseFocusFile(t).trees[0].focuses;
    expect(f[1]).toMatchObject({ x: -2, y: 2 });
    expect(f[0].cost).toBe(7);
    expect(f[2].prerequisites).toEqual([["A", "B"]]);
    expect(t).toContain("# ten weeks");
  });
  it("adds and removes focuses", () => {
    let t = fx.addFocus(SRC, "test_tree", fx.newFocusText({ id: "D", icon: "GFX_d", x: 0, y: 1, cost: 10, relativeTo: "A", prerequisite: "A" }));
    expect(fx.parseFocusFile(t).trees[0].focuses.map((x) => x.id)).toEqual(["A", "B", "C", "D"]);
    t = fx.removeFocus(t, "A");
    const f = fx.parseFocusFile(t).trees[0].focuses;
    expect(f.map((x) => x.id)).toEqual(["B", "C", "D"]);
    expect(f.every((x) => !x.prerequisites.flat().includes("A") && x.relativeTo !== "A")).toBe(true);
  });
  it("sets reward blocks", () => {
    const t = fx.setFocusBlock(SRC, "C", "completion_reward", "add_stability = 0.1");
    expect(fx.parseFocusFile(t).trees[0].focuses[2].reward).toBe("add_stability = 0.1");
  });
  const ger = "E:/SteamLibrary/steamapps/common/Hearts of Iron IV/common/national_focus/germany.txt";
  it.runIf(fs.existsSync(ger))("reads the real German tree (read only)", () => {
    const f = fx.parseFocusFile(fs.readFileSync(ger, "utf8"));
    const tree = f.trees[0];
    expect(tree.country).toBe("GER");
    expect(tree.focuses.length).toBeGreaterThan(100);
    const pos = fx.layout(tree.focuses);
    expect(pos.get("GER_currency_reforms")).toEqual({ x: 42, y: 1 });
  });
});
