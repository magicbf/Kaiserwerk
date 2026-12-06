import { describe, expect, it } from "vitest";
import { CATALOG, findEntry, newNode } from "../shared/scriptCatalog.ts";
import { hasComments, parseScript, printScript } from "../shared/scriptTree.ts";

describe("script tree", () => {
  it("round-trips typical effect scripts", () => {
    const src = [
      "add_political_power = 50",
      "add_popularity = { ideology = fascism popularity = 0.1 }",
      "if = {",
      "\tlimit = { has_government = democratic date > 1939.1.1 }",
      "\tset_country_flag = went_fascist",
      "}",
      "GER = { add_state_core = 64 }",
    ].join("\n");
    expect(printScript(parseScript(src))).toBe(src);
  });
  it("keeps quotes and nests blocks", () => {
    const src = 'custom_effect_tooltip = "My text"\nhidden_effect = {\n\tset_global_flag = x\n\tset_global_flag = y\n\tset_global_flag = z\n\tset_global_flag = w\n}';
    const nodes = parseScript(src);
    expect(nodes[0]).toMatchObject({ key: "custom_effect_tooltip", value: "My text", quoted: true });
    expect(printScript(nodes)).toBe(src);
  });
  it("detects comments but not # inside quotes", () => {
    expect(hasComments("a = 1 # note")).toBe(true);
    expect(hasComments('a = "x # y"')).toBe(false);
  });
  it("builds new entries with defaults", () => {
    const e = findEntry("effect", "add_popularity")!;
    expect(printScript([newNode(e) as never])).toBe("add_popularity = { ideology = democratic popularity = 0.1 }");
    expect(printScript([newNode(findEntry("trigger", "has_stability")!) as never])).toBe("has_stability > 0.5");
  });
  it("has unique keys per kind", () => {
    const seen = new Set<string>();
    for (const c of CATALOG) {
      const k = `${c.kind}:${c.key}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
  });
});
