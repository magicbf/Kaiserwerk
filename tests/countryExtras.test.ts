import { describe, expect, it } from "vitest";
import { cosmeticId, extrasFiles, parseExtras, type Extras } from "../shared/countryExtras.ts";
import { setManagedRoot } from "../shared/managed.ts";

const e: Extras = { cosmetic: [{ id: "KW_EMPIRE", name: "Empire", adjective: "Imperial", color: [200, 10, 10], flag: null }], governments: [{ tag: "GER", ideology: "fascism", name: "Reich", adjective: "Reichish", flag: null }] };

describe("country extras", () => {
  it("writes cosmetic tags after the game's own and words for governments", () => {
    const f = extrasFiles(e, "OLD_TAG = {\n\tcolor = { 1 1 1 }\n}\n", "");
    expect(f["common/countries/cosmetic.txt"]).toContain("OLD_TAG");
    expect(f["common/countries/cosmetic.txt"]).toContain("KW_EMPIRE = {");
    expect(f["localisation/english/replace/kaiserwerk_extras_l_english.yml"]).toContain('GER_fascism_ADJ:0 "Reichish"');
    expect(parseExtras(f["kaiserwerk/country_extras.json"])).toEqual(e);
  });
  it("replaces its own part and can disappear again", () => {
    const a = setManagedRoot("X = { }\n", "cosmetic", "A = { }");
    const b = setManagedRoot(a, "cosmetic", "B = { }");
    expect(b).toContain("B = { }");
    expect(b).not.toContain("A = { }");
    expect(b).toContain("X = { }");
    expect(setManagedRoot(b, "cosmetic", "").trim()).toBe("X = { }");
    expect(extrasFiles({ cosmetic: [], governments: [] }, "X = { }\n", "")["common/countries/cosmetic.txt"]).toBeNull();
    expect(cosmeticId("Great Empire!")).toBe("KW_GREAT_EMPIRE");
  });
});
