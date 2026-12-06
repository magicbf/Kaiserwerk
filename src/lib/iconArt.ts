// Draws game-style pictures in the browser: a symbol and/or your own image, toned and framed so it fits
// next to the game's own artwork. The result is plain RGBA, which shared/dds.ts turns into a game file.
import {
  Anchor,
  Atom,
  BookOpen,
  Castle,
  Cog,
  Crown,
  Factory,
  Flag,
  Flame,
  Fuel,
  Globe,
  Hammer,
  Handshake,
  Heart,
  Landmark,
  Mountain,
  Pickaxe,
  Plane,
  RadioTower,
  Rocket,
  Scale,
  Shield,
  Ship,
  Star,
  Sword,
  Swords,
  TrainFront,
  Truck,
  Users,
  Wheat,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export const SYMBOLS: Record<string, { label: string; icon: LucideIcon }> = {
  star: { label: "Star", icon: Star },
  cog: { label: "Industry", icon: Cog },
  factory: { label: "Factory", icon: Factory },
  sword: { label: "Sword", icon: Sword },
  swords: { label: "Battle", icon: Swords },
  shield: { label: "Shield", icon: Shield },
  wheat: { label: "Farming", icon: Wheat },
  ship: { label: "Navy", icon: Ship },
  anchor: { label: "Anchor", icon: Anchor },
  plane: { label: "Air force", icon: Plane },
  rocket: { label: "Rocketry", icon: Rocket },
  landmark: { label: "Government", icon: Landmark },
  flag: { label: "Flag", icon: Flag },
  crown: { label: "Crown", icon: Crown },
  hammer: { label: "Labour", icon: Hammer },
  book: { label: "Education", icon: BookOpen },
  handshake: { label: "Diplomacy", icon: Handshake },
  flame: { label: "Revolution", icon: Flame },
  scale: { label: "Law", icon: Scale },
  users: { label: "People", icon: Users },
  castle: { label: "Fortress", icon: Castle },
  train: { label: "Railways", icon: TrainFront },
  radio: { label: "Radio", icon: RadioTower },
  fuel: { label: "Oil", icon: Fuel },
  pickaxe: { label: "Mining", icon: Pickaxe },
  atom: { label: "Science", icon: Atom },
  heart: { label: "Morale", icon: Heart },
  globe: { label: "World", icon: Globe },
  mountain: { label: "Mountains", icon: Mountain },
  truck: { label: "Logistics", icon: Truck },
  wrench: { label: "Engineering", icon: Wrench },
  zap: { label: "Energy", icon: Zap },
};

export interface Palette {
  label: string;
  /** dark edge, base, light */
  dark: string;
  base: string;
  light: string;
  /** symbol colour */
  ink: string;
}

export const PALETTES: Record<string, Palette> = {
  imperial: { label: "Imperial gold", dark: "#2a1f0c", base: "#6b5322", light: "#c9a24a", ink: "#f3e3b0" },
  red: { label: "Red", dark: "#2b0b0b", base: "#7a1e1e", light: "#c24a3c", ink: "#f4d6c8" },
  blue: { label: "Blue", dark: "#0b1730", base: "#1f3f78", light: "#5a86c8", ink: "#dbe8fa" },
  brown: { label: "Brown", dark: "#1f1710", base: "#5c4630", light: "#9a7a52", ink: "#efe0c4" },
  green: { label: "Green", dark: "#0d1f12", base: "#2c5a34", light: "#6ea06a", ink: "#e1f1d9" },
  grey: { label: "Steel", dark: "#14181d", base: "#3f4a56", light: "#8392a3", ink: "#e8edf2" },
  purple: { label: "Purple", dark: "#1a1026", base: "#4b2c73", light: "#8b63b8", ink: "#eadff6" },
};

export interface ArtSpec {
  width: number;
  height: number;
  palette: string;
  symbol: string | null;
  /** the person's own picture, already loaded */
  picture: HTMLImageElement | null;
  /** how strongly the palette colours the picture, 0 to 1 */
  tone: number;
  /** picture zoom, 1 = fill the frame */
  zoom: number;
  /** picture offset, -1 to 1 */
  panX: number;
  panY: number;
  /** keep the corners rounded and see-through like the game's focus icons */
  rounded: boolean;
}

export const FOCUS_ART = { width: 94, height: 76 };

const svgCache = new Map<string, Promise<HTMLImageElement>>();
function symbolImage(key: string, color: string): Promise<HTMLImageElement> {
  const k = `${key}|${color}`;
  let p = svgCache.get(k);
  if (!p) {
    const icon = SYMBOLS[key]?.icon;
    p = new Promise((resolve, reject) => {
      if (!icon) return reject(new Error("Unknown symbol"));
      const svg = renderToStaticMarkup(createElement(icon, { size: 256, color, strokeWidth: 1.5 }));
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not draw the symbol"));
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
    svgCache.set(k, p);
  }
  return p;
}

/** Load a picture from a File (the person's own image). */
export function loadPicture(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not a picture this app can read. Try PNG, JPG, WebP or GIF."));
    };
    img.src = url;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw into a canvas of exactly spec.width x spec.height. Works at 1x so it is the real game pixels. */
export async function renderArt(canvas: HTMLCanvasElement, spec: ArtSpec): Promise<void> {
  const { width: w, height: h } = spec;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const pal = PALETTES[spec.palette] ?? PALETTES.imperial;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (spec.rounded) {
    roundRect(ctx, 0, 0, w, h, Math.round(Math.min(w, h) * 0.09));
    ctx.clip();
  }
  // background: a lit gradient in the palette
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.38, 2, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  bg.addColorStop(0, pal.light);
  bg.addColorStop(0.55, pal.base);
  bg.addColorStop(1, pal.dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (spec.picture) {
    const img = spec.picture;
    const cover = Math.max(w / img.width, h / img.height) * spec.zoom;
    const dw = img.width * cover, dh = img.height * cover;
    const x = (w - dw) / 2 + spec.panX * (dw - w) * 0.5;
    const y = (h - dh) / 2 + spec.panY * (dh - h) * 0.5;
    ctx.filter = `grayscale(${0.25 + 0.6 * spec.tone}) contrast(1.12) brightness(0.95)`;
    ctx.drawImage(img, x, y, dw, dh);
    ctx.filter = "none";
    // colour wash so it sits in the same palette as the game's art
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = 0.35 + 0.55 * spec.tone;
    ctx.fillStyle = pal.light;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.25 + 0.5 * spec.tone;
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  if (spec.symbol) {
    const sym = await symbolImage(spec.symbol, pal.ink);
    const size = spec.picture ? Math.min(w, h) * 0.42 : Math.min(w, h) * 0.72;
    const cx = spec.picture ? w * 0.5 : w * 0.5;
    const cy = spec.picture ? h * 0.5 : h * 0.5;
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = Math.max(2, size * 0.08);
    ctx.shadowOffsetY = Math.max(1, size * 0.04);
    ctx.globalAlpha = spec.picture ? 0.92 : 1;
    ctx.drawImage(sym, cx - size / 2, cy - size / 2, size, size);
    ctx.globalAlpha = 1;
    ctx.shadowColor = "transparent";
  }

  // vignette and a thin light edge
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = pal.light;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5;
  if (spec.rounded) roundRect(ctx, 1, 1, w - 2, h - 2, Math.round(Math.min(w, h) * 0.09) - 1);
  else {
    ctx.beginPath();
    ctx.rect(1, 1, w - 2, h - 2);
  }
  ctx.stroke();
  ctx.restore();
}

export function canvasToImage(canvas: HTMLCanvasElement): { width: number; height: number; rgba: Uint8ClampedArray } {
  const ctx = canvas.getContext("2d")!;
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: d.width, height: d.height, rgba: d.data };
}

/** The person's picture cropped to fill w x h (no toning), as RGBA. Used for flags, portraits and the like. */
export function pictureRgba(img: HTMLImageElement, w: number, h: number, zoom = 1, panX = 0, panY = 0): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  const cover = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * cover, dh = img.height * cover;
  ctx.drawImage(img, (w - dw) / 2 + panX * (dw - w) * 0.5, (h - dh) / 2 + panY * (dh - h) * 0.5, dw, dh);
  return ctx.getImageData(0, 0, w, h).data;
}
