import { describe, expect, it } from "vitest";
import * as v from "../shared/validate.ts";

describe("validator", () => {
  it("finds unbalanced braces and open quotes", () => {
    const i = v.checkSyntax("a.txt", 'x = {\n  y = { z = 1 }\n  name = "open\n}\n}\n');
    expect(i.map((x) => [x.line, x.message.slice(0, 12)])).toEqual([[3, "A quote is n"], [5, "This } has n"]]);
    expect(v.checkSyntax("b.txt", "a = {\n b = { # } comment\n}\n")[0].line).toBe(1);
    expect(v.checkSyntax("c.txt", 'a = { b = "}" }')).toEqual([]);
  });
  it("checks localisation files", () => {
    expect(v.checkLocFile("localisation/english/x_l_english.yml", '﻿l_english:\n KEY:0 "ok"\n')).toEqual([]);
    const bad = v.checkLocFile("localisation/english/x_l_english.yml", 'l_german:\nKEY:0 "a"\n KEY:0 b\n');
    expect(bad.map((x) => x.message.slice(0, 20))).toEqual(["The file is not save", "The header says l_ge", "Lines under the head", "The text of KEY is n", "KEY is defined twice"]);
    expect(v.checkLocFile("localisation/x.yml", "")[0].level).toBe("error");
  });
  it("checks focus and tech references", () => {
    const focus = "focus_tree = { id = t focus = { id = A icon = GFX_x prerequisite = { focus = Z } } focus = { id = B icon = GFX_y relative_position_id = A } }";
    const f = v.checkFocusFiles(new Map([["f.txt", focus]]), new Set());
    expect(f.ids).toEqual(["A", "B"]);
    expect(f.issues.map((x) => x.message)).toEqual(["A requires Z, which does not exist."]);
    const tech = "technologies = { t1 = { path = { leads_to_tech = t9 } XOR = { t2 } folder = { name = nope position = { x = 0 y = 0 } } } }";
    const t = v.checkTechFiles(new Map([["t.txt", tech]]), new Set(["t2"]), new Set(["infantry_folder"]));
    expect(t.issues.map((x) => x.message)).toEqual(["t1 leads to t9, which does not exist.", "t1 is in folder nope, which the game does not know."]);
  });
  it("checks states", () => {
    const states = [
      { id: 1, file: "history/states/1-a.txt", owner: "GER", provinces: [10, 11] },
      { id: 2, file: "history/states/2-b.txt", owner: "XXX", provinces: [11, 99] },
    ];
    const i = v.checkStates(states, new Set(["history/states/2-b.txt"]), new Set(["GER"]), new Set([99]));
    expect(i.map((x) => x.message)).toEqual([
      "State 2 is owned by XXX, which is not a country.",
      "Province 11 is in state 2 and also in state 1 (history/states/1-a.txt).",
      "State 2 contains sea province 99.",
    ]);
    expect(i.length).toBe(3);
  });
  it("checks the descriptor", () => {
    expect(v.checkDescriptor('name="x"\nsupported_version="1.20.*"')).toEqual([]);
    expect(v.checkDescriptor(null)[0].level).toBe("error");
  });
});
