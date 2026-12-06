import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { parseIdeas, removeIdea, upsertIdea } from "../shared/ideas.ts";
import { parseModifierDoc } from "../shared/modifiers.ts";

describe("ideas", () => {
  it("round-trips", () => {
    let t = upsertIdea("", { id: "KW_x", picture: "generic_air_bonus", tag: "GER", modifiers: [{ key: "army_attack_factor", value: 0.1 }, { key: "can_x", value: true }] });
    t = upsertIdea(t, { id: "KW_y", picture: "", tag: "", modifiers: [] });
    const back = parseIdeas(t);
    expect(back[0]).toEqual({ id: "KW_x", picture: "generic_air_bonus", tag: "GER", modifiers: [{ key: "army_attack_factor", value: 0.1 }, { key: "can_x", value: true }] });
    expect(back).toHaveLength(2);
    expect(parseIdeas(removeIdea(t, "KW_x")).map((i) => i.id)).toEqual(["KW_y"]);
  });
  const G = "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
  it.runIf(fs.existsSync(G))("reads the game's modifier list (read only)", () => {
    const m = parseModifierDoc(fs.readFileSync(`${G}/documentation/modifiers_documentation.md`, "utf8"));
    expect(m.length).toBeGreaterThan(500);
    const a = m.find((x) => x.key === "annex_cost_factor")!;
    expect(a.kind).toBe("number");
    expect(a.categories).toContain("peace");
  });
});
