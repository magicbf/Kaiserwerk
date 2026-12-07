import { describe, expect, it } from "vitest";
import { emptyGui, guiFiles, loadingGfx, menuFiles, overridesGfx, parseGui, soundAsset } from "../shared/gui.ts";
import { parseSprites } from "../shared/dds.ts";

describe("gui", () => {
  it("writes picture overrides the sprite reader understands", () => {
    const t = overridesGfx([{ sprite: "GFX_button", from: "interface/x.gfx", width: 10, height: 10, frames: 2, id: "button" }]);
    expect(parseSprites(t).get("GFX_button")).toEqual({ texture: "gfx/interface/kaiserwerk/overrides/button.dds", frames: 2 });
    expect(parseSprites(loadingGfx([{ id: "a", tip: "" }])).has("GFX_load_kw_a")).toBe(true);
  });
  it("writes sounds and the menu theme", () => {
    expect(soundAsset([{ id: "click", file: "click.wav", volume: 0.8, replaces: "click_close" }])).toContain('name = "click_close"');
    expect(menuFiles({ file: "t.ogg", title: "t", volume: 1 })!.station).toContain("mainmenu");
    expect(menuFiles(null)).toBeNull();
  });
  it("clears what is no longer used and round-trips", () => {
    const f = guiFiles(emptyGui(), "");
    expect(f["interface/zz_kaiserwerk_overrides.gfx"]).toBeNull();
    expect(parseGui(f["kaiserwerk/gui.json"])).toEqual(emptyGui());
  });
});
