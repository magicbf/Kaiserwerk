import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { characterId, parseCharacters, parseIdeologies, parseTraitNames, removeCharacter, upsertCharacter, type Character } from "../shared/characters.ts";

const base: Character = { id: "KWR_anna", gender: "female", portrait: "GFX_p_a", portraitSmall: "GFX_p_a_small", leader: { ideology: "liberalism", traits: ["a", "b"], expire: "1965.1.1.1" }, advisor: { slot: "theorist", cost: 120, traits: ["t"] } };

describe("characters", () => {
  it("round-trips a mod file", () => {
    let t = upsertCharacter("", base, "KWR");
    t = upsertCharacter(t, { id: "KWR_bob", gender: "male", portrait: "", portraitSmall: "", army: { kind: "field_marshal", skill: 3, attack: 2, defense: 1, planning: 4, logistics: 2, traits: [] } }, "KWR");
    const back = parseCharacters(t);
    expect(back).toHaveLength(2);
    expect(back[0]).toEqual(base);
    expect(back[1].army?.kind).toBe("field_marshal");
    t = upsertCharacter(t, { ...base, gender: "male" }, "KWR");
    expect(parseCharacters(t)[0].gender).toBe("male");
    expect(parseCharacters(removeCharacter(t, "KWR_anna", "KWR")).map((c) => c.id)).toEqual(["KWR_bob"]);
  });
  it("makes unique ids", () => {
    expect(characterId("GER", "Jürgen Müller", new Set())).toBe("GER_jurgen_muller");
    expect(characterId("GER", "A", new Set(["GER_a"]))).toBe("GER_a_2");
  });
  const G = "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
  it.runIf(fs.existsSync(G))("reads the game's files (read only)", () => {
    const ger = parseCharacters(fs.readFileSync(`${G}/common/characters/GER.txt`, "utf8"));
    expect(ger.find((c) => c.id === "GER_adolf_hitler")?.leader?.ideology).toBe("nazism");
    expect(parseIdeologies(fs.readFileSync(`${G}/common/ideologies/00_ideologies.txt`, "utf8")).get("fascism")).toContain("nazism");
    expect(parseTraitNames(fs.readFileSync(`${G}/common/country_leader/00_traits.txt`, "utf8"))).toContain("GER_der_fuhrer");
  });
});
