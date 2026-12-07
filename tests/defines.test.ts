import { describe, expect, it } from "vitest";
import { idOf, matchTopic, parseDefines, parseOverrides, scaleRaw, TOPICS, writeOverrides } from "../shared/defines.ts";

const SRC = `NDefines = {
NGame = {
	START_DATE = "1936.1.1.12", -- when the game starts
	LAG_DAYS_FOR_LOWER_SPEED = 3,
	-- a list we skip
	LIST = { 1, 2, 3 },
	USE_THING = true,
},

NProduction = {
	-- speed of one factory
	BASE_FACTORY_SPEED = 4.5,
	NEGATIVE = -0.5,
},
}
`;

describe("defines", () => {
  it("reads the nested tables", () => {
    const d = parseDefines(SRC);
    expect(d.map(idOf)).toEqual(["NGame.START_DATE", "NGame.LAG_DAYS_FOR_LOWER_SPEED", "NGame.USE_THING", "NProduction.BASE_FACTORY_SPEED", "NProduction.NEGATIVE"]);
    expect(d[0]).toMatchObject({ raw: '"1936.1.1.12"', kind: "string", note: "when the game starts" });
    expect(d[3]).toMatchObject({ kind: "number", raw: "4.5", note: "speed of one factory" });
    expect(d[2].kind).toBe("bool");
  });
  it("round-trips the override file", () => {
    const m = new Map([["NProduction.BASE_FACTORY_SPEED", "9"], ["NGame.START_DATE", '"1939.9.1.12"']]);
    const t = writeOverrides(m)!;
    expect(parseOverrides(t)).toEqual(m);
    expect(writeOverrides(new Map())).toBeNull();
  });
  it("filters by topic and scales", () => {
    const d = parseDefines(SRC);
    expect(d.filter((x) => matchTopic(x, TOPICS.find((t) => t.label === "Production")!.re)).map((x) => x.key)).toContain("BASE_FACTORY_SPEED");
    expect(scaleRaw("4.5", 2)).toBe("9");
    expect(scaleRaw("0.1", 1.1)).toBe("0.11");
  });
});
