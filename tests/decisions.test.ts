import { describe, expect, it } from "vitest";
import { parseCategories, parseDecisions, upsertBy, writeCategories, writeDecisions, type Decision, type DecisionCategory } from "../shared/decisions.ts";

describe("decisions", () => {
  it("round-trips categories and decisions", () => {
    const cats: DecisionCategory[] = [{ id: "kw_cat", icon: "GFX_decision_category_generic", priority: 60, tag: "GER" }, { id: "kw_cat2", icon: "", priority: 50, tag: "" }];
    expect(parseCategories(writeCategories(cats))).toEqual(cats);
    const d: Decision = { id: "kw_dec", category: "kw_cat", icon: "GFX_decision_oil", cost: 25, daysRemove: 30, daysReEnable: 10, fireOnce: true, visible: "has_war = no", available: "is_major = yes", complete: "add_stability = 0.05\nadd_political_power = 10", remove: "add_war_support = 0.02", aiBase: 5 };
    const list = upsertBy([d], { ...d, id: "kw_dec2", category: "kw_cat2", daysRemove: 0, daysReEnable: 0, fireOnce: false, visible: "", available: "", remove: "", aiBase: 0 });
    const back = parseDecisions(writeDecisions(list));
    expect(back).toEqual(list);
  });
});
