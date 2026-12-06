import { describe, expect, it } from "vitest";
import { encodeTga, flagFiles, renderFlag } from "../shared/flag.ts";
import { historyFile, newCountryFiles, popularities, tagProblem } from "../shared/countryGen.ts";
import { parse, getBlock, getStr, getNum } from "../shared/script.ts";

describe("new country", () => {
  it("validates tags", () => {
    const have = new Set(["GER"]);
    expect(tagProblem("GER", have)).toMatch(/already/);
    expect(tagProblem("CON", have)).toMatch(/reserved/);
    expect(tagProblem("D05", have)).toMatch(/civil-war/);
    expect(tagProblem("ge1", have)).toBeTruthy();
    expect(tagProblem("RHL", have)).toBeNull();
  });
  it("popularities sum to 100", () => {
    for (const p of [20, 33, 60, 100]) expect(Object.values(popularities("fascism", p)).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it("writes parseable files", () => {
    const c = { tag: "RHL", name: "Rhineland", adjective: "Rhenish", color: [1, 2, 3] as [number, number, number], culture: "western_european", ideology: "democratic" as const, popularity: 55, capital: 42, electionsAllowed: true, stability: 60, warSupport: 20, researchSlots: 3 };
    const files = newCountryFiles(c, "", "", "common/countries/Rhineland.txt");
    expect(files["common/country_tags/kaiserwerk_countries.txt"]).toContain('RHL = "countries/Rhineland.txt"');
    const h = parse(historyFile(c));
    expect(getNum(h, "capital")).toBe(42);
    expect(getStr(getBlock(h, "set_politics"), "ruling_party")).toBe("democratic");
  });
  it("encodes TGA flags", () => {
    const px = renderFlag("vertical3", [[255, 0, 0], [0, 255, 0], [0, 0, 255]], 82, 52);
    const tga = encodeTga(px, 82, 52);
    expect(tga.length).toBe(18 + 82 * 52 * 4);
    expect([tga[2], tga[12], tga[14], tga[16]]).toEqual([2, 82, 52, 32]);
    expect([tga[18], tga[19], tga[20]]).toEqual([0, 0, 255]); // BGR of red, top-left
    expect(Object.keys(flagFiles("RHL", "solid", [[1, 2, 3]]))).toEqual(["gfx/flags/RHL.tga", "gfx/flags/medium/RHL.tga", "gfx/flags/small/RHL.tga"]);
  });
});
