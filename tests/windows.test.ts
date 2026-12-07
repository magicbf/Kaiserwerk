import { describe, expect, it } from "vitest";
import { parseSpans } from "../shared/edit.ts";
import { parseSprites } from "../shared/dds.ts";
import { checkWindows, newElement, newWindow, parseWindows, windowFiles } from "../shared/windows.ts";

describe("windows", () => {
  const w = newWindow("panel");
  w.visible = "has_war = yes";
  const b = { ...newElement(w, "button"), effect: "add_stability = 0.05" };
  const t = newElement(w, "text");
  w.elements = [b, t];

  it("writes gui, sprites and a scripted gui that parse", () => {
    const f = windowFiles([w], "");
    const gui = parseSpans(f["interface/kaiserwerk_windows.gui"]!);
    expect(gui.entries[0].key).toBe("guiTypes");
    expect(f["interface/kaiserwerk_windows.gui"]).toContain('buttonText = "KW_WIN_PANEL_BUTTON1"');
    const sprites = parseSprites(f["interface/kaiserwerk_windows.gfx"]!);
    expect(sprites.get("GFX_kw_panel_panel")?.texture).toBe("gfx/interface/kaiserwerk/windows/panel_panel.dds");
    expect(sprites.get("GFX_kw_panel_button1_button")?.frames).toBe(2);
    const sg = f["common/scripted_guis/kaiserwerk_guis.txt"]!;
    expect(sg).toContain("button1_click = {");
    expect(sg).toContain("has_war = yes");
    expect(parseSpans(sg).entries[0].key).toBe("scripted_gui");
    expect(parseWindows(f["kaiserwerk/windows.json"])).toEqual([w]);
    expect(f["localisation/english/replace/kaiserwerk_windows_l_english.yml"]).toContain("KW_WIN_PANEL_TITLE");
  });
  it("removes everything when there are no windows", () => {
    const f = windowFiles([], "");
    expect(f["interface/kaiserwerk_windows.gui"]).toBeNull();
    expect(f["common/scripted_guis/kaiserwerk_guis.txt"]).toBeNull();
  });
  it("warns about things that stick out or do nothing", () => {
    const bad = { ...w, elements: [{ ...b, effect: "", x: 500 }] };
    const c = checkWindows([bad]).join("|");
    expect(c).toMatch(/sticks out/);
    expect(c).toMatch(/does nothing/);
    expect(checkWindows([w])).toEqual([]);
  });
});
