import { describe, expect, it } from "vitest";
import { diplomacyLines, historyWithDiplomacy, touched, type Diplomacy } from "../shared/diplomacy.ts";
import { getManaged } from "../shared/managed.ts";

const d: Diplomacy = {
  factions: [{ id: "axis", name: "Axis", date: "1936.1.1", leader: "GER", members: ["GER", "ITA"] }],
  relations: [{ date: "1936.1.1", from: "GER", to: "AUS", kind: "guarantee" }, { date: "1936.1.1", from: "SOV", to: "GER", kind: "non_aggression_pact" }],
  wars: [{ date: "1939.9.1", attacker: "GER", defender: "POL", goal: "annex_everything" }],
  ai: [{ date: "1936.1.1", tag: "GER", kind: "conquer", target: "POL", value: 200 }],
};

describe("diplomacy", () => {
  it("writes lines per country and date", () => {
    const m = diplomacyLines(d);
    expect(m.get("GER")!.get("1936.1.1")).toEqual(["create_faction = KW_FACTION_AXIS", "add_to_faction = ITA", "give_guarantee = AUS", 'add_ai_strategy = { type = conquer id = "POL" value = 200 }']);
    expect(m.get("GER")!.get("1939.9.1")![0]).toContain("declare_war_on");
    expect(m.get("SOV")!.get("1936.1.1")![0]).toContain("non_aggression_pact");
    expect(touched(d)).toHaveLength(3);
  });
  it("replaces its own section only", () => {
    const hist = "capital = 64\n1936.1.1 = {\n\tset_research_slots = 3\n}\n";
    const a = historyWithDiplomacy(hist, "GER", "1936.1.1", d);
    expect(a).toContain("set_research_slots = 3");
    expect(getManaged(a, "diplomacy")).toContain("give_guarantee = AUS");
    const b = historyWithDiplomacy(a, "GER", "1936.1.1", { ...d, relations: [], factions: [], ai: [] });
    expect(getManaged(b, "diplomacy")).toBe("");
    expect(b).toContain("set_research_slots = 3");
  });
});
