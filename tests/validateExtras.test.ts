import { describe, expect, it } from "vitest";
import { checkExtras } from "../shared/validateExtras.ts";
import { writeBookmarks } from "../shared/startdate.ts";

describe("extra checks", () => {
  it("flags unbuilt paint, bad dates and factions", () => {
    const f = new Map<string, string>([
      ["kaiserwerk/map_paint.json", JSON.stringify({ strokes: [{ id: 1, radius: 2, pts: [[1, 1]] }], rivers: [] })],
      ["common/bookmarks/kaiserwerk_bookmarks.txt", writeBookmarks([{ id: "x", date: "1936.1.1.12", picture: "", defaultCountry: "GER", isDefault: false, countries: [{ tag: "FRA", ideology: "democratic", minor: false, ideas: [] }] }])],
      ["kaiserwerk/diplomacy.json", JSON.stringify({ factions: [{ id: "a", name: "A", date: "1936.1.1", leader: "", members: [] }], relations: [], wars: [], ai: [] })],
    ]);
    const m = checkExtras(f).map((i) => i.message).join("|");
    expect(m).toMatch(/not been built/);
    expect(m).toMatch(/default country GER/);
    expect(m).toMatch(/no picture/);
    expect(m).toMatch(/no leader/);
    expect(checkExtras(new Map())).toEqual([]);
  });
});
