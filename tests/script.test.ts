import { describe, expect, it } from "vitest";
import { getAll, getBlock, getNum, getStr, items, parse, parseColor, parseLocalisation } from "../shared/script";

describe("paradox script parser", () => {
  it("reads a state file", () => {
    const b = parse(`﻿state={ id=1 name="STATE_1" # Corsica
      manpower = 322900
      history={ owner = FRA victory_points = { 3838 1 } buildings = { infrastructure = 2 3838 = { naval_base = 3 } } add_core_of = COR add_core_of = FRA }
      provinces={ 3838 9851 11804 } }`);
    const s = getBlock(b, "state");
    expect(getNum(s, "id")).toBe(1);
    expect(getStr(s, "name")).toBe("STATE_1");
    expect(getAll(getBlock(s, "history"), "add_core_of")).toEqual(["COR", "FRA"]);
    expect(items(getBlock(s, "provinces"))).toEqual(["3838", "9851", "11804"]);
  });
  it("reads colours and comparison operators", () => {
    const b = parse("GER = { color = HSV { 0.1 0.15 0.4 } } ENG = { color = rgb { 201 56 93 } } limit = { num > 5 x >= 2 }");
    expect(parseColor(getBlock(b, "ENG")?.entries[0].value)).toEqual([201, 56, 93]);
    expect(parseColor(getBlock(b, "GER")?.entries[0].value)).toEqual([102, 96, 87]);
    expect(getBlock(b, "limit")?.entries.map((e) => e.op)).toEqual([">", ">="]);
  });
  it("reads localisation", () => {
    const m = parseLocalisation('﻿l_english:\n  STATE_1:0 "Corsica"\n  FRA: "France" # c\n');
    expect(m.get("STATE_1")).toBe("Corsica");
    expect(m.get("FRA")).toBe("France");
  });
});
