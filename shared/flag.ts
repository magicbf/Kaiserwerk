// Simple generated flags, written as the 32-bit TGA files HOI4 reads from gfx/flags.
export type RGB = [number, number, number];
export type FlagDesign = "horizontal3" | "vertical3" | "horizontal2" | "vertical2" | "nordic" | "disc" | "diagonal" | "solid";

export const FLAG_DESIGNS: { id: FlagDesign; label: string; colors: number }[] = [
  { id: "horizontal3", label: "Three stripes", colors: 3 },
  { id: "vertical3", label: "Tricolour", colors: 3 },
  { id: "horizontal2", label: "Two stripes", colors: 2 },
  { id: "vertical2", label: "Two halves", colors: 2 },
  { id: "nordic", label: "Nordic cross", colors: 3 },
  { id: "disc", label: "Disc", colors: 2 },
  { id: "diagonal", label: "Diagonal", colors: 2 },
  { id: "solid", label: "Plain", colors: 1 },
];

/** HOI4 flag sizes: large, medium and small. */
export const FLAG_SIZES = [
  { dir: "gfx/flags", w: 82, h: 52 },
  { dir: "gfx/flags/medium", w: 41, h: 26 },
  { dir: "gfx/flags/small", w: 10, h: 7 },
];

/** Colour at a point, u and v in 0..1. */
function sample(design: FlagDesign, c: RGB[], u: number, v: number): RGB {
  const [a, b = a, d = b] = c;
  switch (design) {
    case "horizontal3":
      return v < 1 / 3 ? a : v < 2 / 3 ? b : d;
    case "vertical3":
      return u < 1 / 3 ? a : u < 2 / 3 ? b : d;
    case "horizontal2":
      return v < 0.5 ? a : b;
    case "vertical2":
      return u < 0.5 ? a : b;
    case "nordic": {
      const x = u * 82, y = v * 52;
      if (Math.abs(x - 30) < 4 || Math.abs(y - 26) < 4) return d;
      if (Math.abs(x - 30) < 8 || Math.abs(y - 26) < 8) return b;
      return a;
    }
    case "disc": {
      const x = (u - 0.5) * 82, y = (v - 0.5) * 52;
      return x * x + y * y < 15 * 15 ? b : a;
    }
    case "diagonal":
      return u * 52 / 82 + (1 - v) > 1 ? b : a;
    default:
      return a;
  }
}

/** RGBA pixels, row-major from the top-left, supersampled 4x4 so small sizes stay clean. */
export function renderFlag(design: FlagDesign, colors: RGB[], w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const S = 4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const c = sample(design, colors, (x + (sx + 0.5) / S) / w, (y + (sy + 0.5) / S) / h);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      const o = (y * w + x) * 4;
      out[o] = r / (S * S);
      out[o + 1] = g / (S * S);
      out[o + 2] = b / (S * S);
      out[o + 3] = 255;
    }
  return out;
}

/** Uncompressed 32-bit TGA, top-left origin. */
export function encodeTga(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const out = new Uint8Array(18 + w * h * 4);
  out[2] = 2; // uncompressed true colour
  out[12] = w & 255;
  out[13] = w >> 8;
  out[14] = h & 255;
  out[15] = h >> 8;
  out[16] = 32;
  out[17] = 0x28; // 8 alpha bits, top-left origin
  for (let i = 0; i < w * h; i++) {
    out[18 + i * 4] = rgba[i * 4 + 2];
    out[18 + i * 4 + 1] = rgba[i * 4 + 1];
    out[18 + i * 4 + 2] = rgba[i * 4];
    out[18 + i * 4 + 3] = rgba[i * 4 + 3];
  }
  return out;
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The three flag files for a tag (or an ideology variant like GER_fascism), base64-encoded. */
export function flagFiles(tag: string, design: FlagDesign, colors: RGB[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of FLAG_SIZES) out[`${s.dir}/${tag}.tga`] = toBase64(encodeTga(renderFlag(design, colors, s.w, s.h), s.w, s.h));
  return out;
}
