import { describe, expect, it } from "vitest";
import { definedIds, findConflicts } from "../shared/conflicts.ts";

const f = (o: Record<string, string>) => new Map(Object.entries(o));

describe("conflicts", () => {
  it("reads defined ids by folder", () => {
    expect(definedIds("events/a.txt", "country_event = {\n id = my.1\n}\n")).toEqual(["my.1"]);
    expect(definedIds("common/national_focus/a.txt", "focus_tree = { id = t\n focus = {\n id = FOC_A\n }\n}")).toEqual(["FOC_A"]);
    expect(definedIds("common/scripted_effects/a.txt", "# c\nkw_x = {\n}\n")).toEqual(["kw_x"]);
  });
  it("finds replaced files, shared ids and different words", () => {
    const a = { name: "A", files: f({ "common/ideas/x.txt": "ideas = {\n\tcat = {\n\t\tidea_one = { }\n\t}\n}", "localisation/english/a_l_english.yml": 'l_english:\n k:0 "one"', "descriptor.mod": "x" }) };
    const b = { name: "B", files: f({ "common/ideas/y.txt": "ideas = {\n\tcat = {\n\t\tidea_one = { }\n\t}\n}", "common/ideas/x.txt": "ideas = {}", "localisation/english/b_l_english.yml": 'l_english:\n k:0 "two"', "descriptor.mod": "y" }) };
    const c = findConflicts([a, b]);
    expect(c.find((x) => x.kind === "file" && x.what === "common/ideas/x.txt")?.level).toBe("error");
    expect(c.find((x) => x.kind === "key" && x.what === "idea_one")?.mods).toEqual(["A", "B"]);
    expect(c.find((x) => x.kind === "words" && x.what === "k")).toBeTruthy();
    expect(c.find((x) => x.what === "descriptor.mod")).toBeUndefined();
    expect(findConflicts([a])).toEqual([]);
  });
});
