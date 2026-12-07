import { describe, expect, it } from "vitest";
import { catalogEntries, checkScripted, idProblem, parseScripted, scriptedFiles, usesOf, STARTERS, type Scripted } from "../shared/scripted.ts";
import { parseSpans } from "../shared/edit.ts";

const a: Scripted = { id: "kw_boost", kind: "effect", label: "Boost", help: "Give power", params: ["POWER"], body: "add_political_power = $POWER$\nadd_stability = 0.05" };
const t: Scripted = { id: "kw_big", kind: "trigger", label: "Big", help: "", params: [], body: "num_of_factories > 40" };

describe("scripted", () => {
  it("writes the game's files and a model that reads back", () => {
    const f = scriptedFiles([a, t]);
    expect(parseScripted(f["kaiserwerk/scripted.json"])).toEqual([a, t]);
    const root = parseSpans(f["common/scripted_effects/kaiserwerk_effects.txt"]!);
    expect(root.entries[0].key).toBe("kw_boost");
    expect(f["common/scripted_triggers/kaiserwerk_triggers.txt"]).toContain("kw_big = {");
    expect(scriptedFiles([])["common/scripted_effects/kaiserwerk_effects.txt"]).toBeNull();
  });
  it("offers them to the menus", () => {
    const [e, tr] = catalogEntries([a, t]);
    expect(e.fields?.[0].key).toBe("POWER");
    expect(tr).toMatchObject({ key: "kw_big", kind: "trigger", value: "bool" });
  });
  it("checks blanks, braces and names", () => {
    expect(checkScripted([{ ...a, params: [] }]).some((x) => /not one of its blanks/.test(x.message))).toBe(true);
    expect(checkScripted([{ ...a, params: ["POWER", "X"] }]).some((x) => /never used/.test(x.message))).toBe(true);
    expect(checkScripted([{ ...a, body: "x = {" }]).some((x) => /braces/.test(x.message))).toBe(true);
    expect(checkScripted([a, t])).toEqual([]);
    expect(idProblem("Bad", [])).toBeTruthy();
    expect(idProblem("kw_boost", ["kw_boost"])).toBeTruthy();
    expect(STARTERS.every((s) => checkScripted([{ ...s, id: "x" }]).every((c) => c.level !== "error"))).toBe(true);
  });
  it("finds where one is used", () => {
    const files = new Map([
      ["events/e.txt", "option = { kw_boost = { POWER = 5 } }"],
      ["common/scripted_effects/kaiserwerk_effects.txt", "kw_boost = {}"],
    ]);
    expect(usesOf("kw_boost", files)).toEqual(["events/e.txt"]);
  });
});

import { CATALOG, explainEntry } from "../shared/scriptCatalog.ts";
describe("hover help", () => {
  it("explains every entry in words", () => {
    for (const e of CATALOG) expect(explainEntry(e).length).toBeGreaterThan(10);
    expect(explainEntry(CATALOG.find((e) => e.key === "add_popularity")!)).toContain("You fill in: ideology, amount");
  });
});
