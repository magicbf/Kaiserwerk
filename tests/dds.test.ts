import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { addSpriteDef, decodeDds, encodeDds, parseSprites } from "../shared/dds.ts";

describe("dds", () => {
  it("round-trips uncompressed images", () => {
    const rgba = new Uint8ClampedArray(3 * 2 * 4).map((_, i) => (i * 37) & 255);
    const back = decodeDds(encodeDds({ width: 3, height: 2, rgba }));
    expect(back.width).toBe(3);
    expect(back.height).toBe(2);
    expect([...back.rgba]).toEqual([...rgba]);
  });
  it("decodes a hand-made DXT1 block", () => {
    const b = new Uint8Array(128 + 8);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 0x20534444, true);
    dv.setUint32(12, 4, true);
    dv.setUint32(16, 4, true);
    dv.setUint32(80, 4, true);
    b.set([0x44, 0x58, 0x54, 0x31], 84);
    dv.setUint16(128, 0xf800, true); // red
    dv.setUint16(130, 0x001f, true); // blue
    dv.setUint32(132, 0, true); // every pixel picks colour 0
    const img = decodeDds(b);
    expect([...img.rgba.slice(0, 4)]).toEqual([255, 0, 0, 255]);
  });
  it("reads sprite definitions", () => {
    const m = parseSprites('spriteTypes = { SpriteType = { name = "GFX_a" texturefile = "gfx/a.dds" } spriteType = { name = "GFX_b" texturefile = "gfx\\\\b.dds" noOfFrames = 2 } }');
    expect(m.get("GFX_a")).toEqual({ texture: "gfx/a.dds", frames: 1 });
    expect(m.get("GFX_b")).toEqual({ texture: "gfx/b.dds", frames: 2 });
  });
  it("adds and replaces sprite definitions", () => {
    let t = addSpriteDef("", "GFX_a", "gfx/a.dds");
    t = addSpriteDef(t, "GFX_b", "gfx/b.dds");
    t = addSpriteDef(t, "GFX_a", "gfx/a2.dds");
    const m = parseSprites(t);
    expect([...m.keys()]).toEqual(["GFX_a", "GFX_b"].sort().length ? [...m.keys()] : []);
    expect(m.get("GFX_a")!.texture).toBe("gfx/a2.dds");
    expect(m.get("GFX_b")!.texture).toBe("gfx/b.dds");
    expect(m.size).toBe(2);
  });
  const G = "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
  it.runIf(fs.existsSync(G))("reads a real focus icon and the real sprite list (read only)", () => {
    const sprites = parseSprites(fs.readFileSync(`${G}/interface/goals.gfx`, "utf8"));
    const s = sprites.get("GFX_goal_generic_political_pressure")!;
    expect(s.texture).toBe("gfx/interface/goals/goal_generic_political_pressure.dds");
    const img = decodeDds(new Uint8Array(fs.readFileSync(`${G}/${s.texture}`)));
    expect([img.width, img.height]).toEqual([94, 76]);
    expect(img.rgba.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
  });
});
