import { describe, expect, it } from "vitest";
import { getManaged, setManaged } from "../shared/managed.ts";
import { countryStartText, parseBookmarks, parseSituation, stateOwnerText, writeBookmarks, writeOob, type Bookmark } from "../shared/startdate.ts";

const bm: Bookmark = { id: "fall", date: "1939.9.1.12", picture: "GFX_select_date_kw_fall", defaultCountry: "GER", isDefault: false, countries: [{ tag: "GER", ideology: "fascism", minor: false, ideas: ["a", "b"] }, { tag: "LUX", ideology: "neutrality", minor: true, ideas: [] }] };

describe("start dates", () => {
  it("round-trips bookmarks", () => {
    expect(parseBookmarks(writeBookmarks([bm]))).toEqual([bm]);
  });
  it("manages sections without touching the rest", () => {
    const src = "# top\nowner = GER\n1936.1.1 = {\n\tcapital = 64 # keep\n}\n";
    const a = setManaged(src, ["1936.1.1"], "x", "recruit_character = A");
    expect(a).toContain("capital = 64 # keep");
    expect(getManaged(a, "x")).toBe("recruit_character = A");
    const b = setManaged(a, ["1936.1.1"], "x", "recruit_character = B");
    expect(getManaged(b, "x")).toBe("recruit_character = B");
    expect(b.match(/kaiserwerk:x begin/g)).toHaveLength(1);
    expect(setManaged(b, ["1936.1.1"], "x", "")).toBe(src.replace("\n}\n", "\n}\n").replace(/\n$/, "\n"));
  });
  it("writes a state owner into history", () => {
    const t = stateOwnerText("state = {\n\tid = 1\n\thistory = {\n\t\towner = FRA\n\t}\n}\n", "1939.9.1.12", "GER", "x");
    expect(t).toMatch(/1939\.9\.1 = \{/);
    expect(t).toContain("owner = GER");
    expect(t).toContain("owner = FRA");
  });
  it("writes country leaders and armies", () => {
    const t = countryStartText("capital = 64\n", "1939.9.1.12", [{ tag: "GER", character: "GER_x", promote: true }], "KW_GER_fall", "fall");
    expect(t).toContain("promote_character = GER_x");
    expect(t).toContain('oob = "KW_GER_fall"');
    const o = writeOob([{ tag: "GER", template: "kw_infantry", province: 3000, count: 2, experience: 30, equipment: 90, name: "Test" }]);
    expect(o).toContain("division_template = \"Infantry Division\"");
    expect(o).toContain('name = "Test 2"');
    expect(parseSituation("bad").armies).toEqual([]);
  });
});
