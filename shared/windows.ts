// Custom windows: a panel with text, pictures and buttons placed on the screen, shown by a scripted GUI
// whose buttons run effects. The model lives in the mod; the game's gui, gfx and scripted GUI files are generated.
import { setLocKey } from "./stateEdit.ts";

export const WINDOWS_FILE = "kaiserwerk/windows.json";
export const WINDOWS_GUI = "interface/kaiserwerk_windows.gui";
export const WINDOWS_GFX = "interface/kaiserwerk_windows.gfx";
export const SCRIPTED_GUIS = "common/scripted_guis/kaiserwerk_guis.txt";
export const WINDOWS_LOC = "localisation/english/replace/kaiserwerk_windows_l_english.yml";
export const SCREEN = { width: 1920, height: 1080 };

export type ElementKind = "text" | "button" | "image";
export interface WinElement {
  id: string;
  kind: ElementKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** text shown (texts and buttons) */
  text: string;
  /** effect script run when the button is pressed */
  effect: string;
  /** a sprite name from the mod or the game (images) */
  sprite: string;
}
export type Anchor = "UPPER_LEFT" | "UPPER_RIGHT" | "LOWER_LEFT" | "LOWER_RIGHT" | "CENTER";
export interface Win {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** where on the screen x and y are measured from */
  anchor: Anchor;
  /** condition (script) under which the window is shown */
  visible: string;
  /** panel colour as r g b */
  color: [number, number, number];
  elements: WinElement[];
}
export const ANCHORS: { id: Anchor; label: string }[] = [
  { id: "UPPER_LEFT", label: "Top left" },
  { id: "UPPER_RIGHT", label: "Top right" },
  { id: "LOWER_LEFT", label: "Bottom left" },
  { id: "LOWER_RIGHT", label: "Bottom right" },
  { id: "CENTER", label: "Centre" },
];

export const winName = (id: string) => `kw_${id}_window`;
export const panelSprite = (id: string) => `GFX_kw_${id}_panel`;
export const buttonSprite = (id: string, el: string) => `GFX_kw_${id}_${el}_button`;
export const panelTexture = (id: string) => `gfx/interface/kaiserwerk/windows/${id}_panel.dds`;
export const buttonTexture = (id: string, el: string) => `gfx/interface/kaiserwerk/windows/${id}_${el}_button.dds`;
export const textKey = (id: string, el: string) => `KW_WIN_${id.toUpperCase()}_${el.toUpperCase()}`;
export const titleKey = (id: string) => `KW_WIN_${id.toUpperCase()}_TITLE`;

export function parseWindows(src: string | null): Win[] {
  if (!src) return [];
  try {
    return ((JSON.parse(src) as { windows?: Win[] }).windows ?? []).filter((w) => w && typeof w.id === "string");
  } catch {
    return [];
  }
}

export function newWindow(id: string): Win {
  return { id, title: "My window", x: 40, y: 140, w: 360, h: 220, anchor: "UPPER_LEFT", visible: "", color: [20, 32, 56], elements: [] };
}
export function newElement(win: Win, kind: ElementKind): WinElement {
  let n = win.elements.length + 1;
  while (win.elements.some((e) => e.id === `${kind}${n}`)) n++;
  const size = kind === "button" ? { w: 160, h: 34 } : kind === "text" ? { w: 200, h: 24 } : { w: 64, h: 64 };
  return { id: `${kind}${n}`, kind, x: 20, y: 50 + (win.elements.length % 6) * 40, ...size, text: kind === "button" ? "Press me" : kind === "text" ? "Some text" : "", effect: "", sprite: "" };
}

const pos = (x: number, y: number) => `position = { x = ${x} y = ${y} }`;
export function guiText(list: Win[]): string {
  if (!list.length) return "";
  const parts = list.map((w) => {
    const L = [
      "\tcontainerWindowType = {",
      `\t\tname = "${winName(w.id)}"`,
      `\t\t${pos(w.x, w.y)}`,
      `\t\tsize = { width = ${w.w} height = ${w.h} }`,
      `\t\tOrientation = "${w.anchor}"`,
      `\t\tmovable = no`,
      "\t\ticonType = {",
      `\t\t\tname = "${w.id}_bg"`,
      `\t\t\tspriteType = "${panelSprite(w.id)}"`,
      `\t\t\t${pos(0, 0)}`,
      "\t\t}",
      "\t\tinstantTextboxType = {",
      `\t\t\tname = "${w.id}_title"`,
      `\t\t\t${pos(14, 10)}`,
      '\t\t\tfont = "Main_14"',
      `\t\t\ttext = "${titleKey(w.id)}"`,
      `\t\t\tmaxWidth = ${Math.max(40, w.w - 28)}`,
      "\t\t\tmaxHeight = 24",
      "\t\t}",
    ];
    for (const e of w.elements) {
      if (e.kind === "text")
        L.push("\t\tinstantTextboxType = {", `\t\t\tname = "${e.id}"`, `\t\t\t${pos(e.x, e.y)}`, '\t\t\tfont = "Main_14"', `\t\t\ttext = "${textKey(w.id, e.id)}"`, `\t\t\tmaxWidth = ${e.w}`, `\t\t\tmaxHeight = ${e.h}`, "\t\t}");
      else if (e.kind === "button")
        L.push("\t\tbuttonType = {", `\t\t\tname = "${e.id}"`, `\t\t\t${pos(e.x, e.y)}`, `\t\t\tquadTextureSprite = "${buttonSprite(w.id, e.id)}"`, `\t\t\tbuttonText = "${textKey(w.id, e.id)}"`, '\t\t\tbuttonFont = "Main_14_black"', "\t\t}");
      else if (e.sprite)
        L.push("\t\ticonType = {", `\t\t\tname = "${e.id}"`, `\t\t\t${pos(e.x, e.y)}`, `\t\t\tspriteType = "${e.sprite}"`, "\t\t}");
    }
    L.push("\t}");
    return L.join("\n");
  });
  return `guiTypes = {\n${parts.join("\n")}\n}\n`;
}

export function gfxText(list: Win[]): string {
  if (!list.length) return "";
  const sprites: string[] = [];
  for (const w of list) {
    sprites.push(`\tspriteType = {\n\t\tname = "${panelSprite(w.id)}"\n\t\ttexturefile = "${panelTexture(w.id)}"\n\t}`);
    for (const e of w.elements.filter((x) => x.kind === "button")) sprites.push(`\tspriteType = {\n\t\tname = "${buttonSprite(w.id, e.id)}"\n\t\ttexturefile = "${buttonTexture(w.id, e.id)}"\n\t\tnoOfFrames = 2\n\t}`);
  }
  return `spriteTypes = {\n${sprites.join("\n")}\n}\n`;
}

const indent = (t: string, n: string) => t.trim().split(/\r?\n/).map((l) => `${n}${l}`).join("\n");
export function scriptedGuiText(list: Win[]): string {
  if (!list.length) return "";
  const parts = list.map((w) => {
    const eff = w.elements.filter((e) => e.kind === "button" && e.effect.trim()).map((e) => `\t\t\t${e.id}_click = {\n${indent(e.effect, "\t\t\t\t")}\n\t\t\t}`);
    return [
      `\t${w.id}_gui = {`,
      "\t\tcontext_type = player_context",
      `\t\twindow_name = "${winName(w.id)}"`,
      w.visible.trim() ? `\t\tvisible = {\n${indent(w.visible, "\t\t\t")}\n\t\t}` : "\t\tvisible = {\n\t\t\talways = yes\n\t\t}",
      eff.length ? `\t\teffects = {\n${eff.join("\n")}\n\t\t}` : "",
      "\t}",
    ].filter(Boolean).join("\n");
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\nscripted_gui = {\n${parts.join("\n")}\n}\n`;
}

export function windowLoc(loc: string, list: Win[]): string {
  for (const w of list) {
    loc = setLocKey(loc, "english", titleKey(w.id), w.title || " ");
    for (const e of w.elements) if (e.kind !== "image") loc = setLocKey(loc, "english", textKey(w.id, e.id), e.text || " ");
  }
  return loc;
}

/** Problems a person can fix, in plain words. */
export function checkWindows(list: Win[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const w of list) {
    if (ids.has(w.id)) out.push(`Two windows are called ${w.id}.`);
    ids.add(w.id);
    for (const e of w.elements) {
      if (e.x < 0 || e.y < 0 || e.x + e.w > w.w || e.y + e.h > w.h) out.push(`In "${w.title}", "${e.id}" sticks out of the window.`);
      if (e.kind === "button" && !e.effect.trim()) out.push(`In "${w.title}", the button "${e.text}" does nothing yet.`);
      if (e.kind === "image" && !e.sprite) out.push(`In "${w.title}", the picture "${e.id}" has no picture chosen.`);
    }
  }
  return out;
}

export function windowFiles(list: Win[], loc: string): Record<string, string | null> {
  return {
    [WINDOWS_FILE]: list.length ? JSON.stringify({ windows: list }) : null,
    [WINDOWS_GUI]: list.length ? guiText(list) : null,
    [WINDOWS_GFX]: list.length ? gfxText(list) : null,
    [SCRIPTED_GUIS]: list.length ? scriptedGuiText(list) : null,
    [WINDOWS_LOC]: windowLoc(loc, list),
  };
}
