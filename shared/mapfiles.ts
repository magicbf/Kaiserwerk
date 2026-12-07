// Map files the painter writes: definition.csv, railways.txt, supply_nodes.txt, adjacencies.csv and the
// two images (provinces.bmp, rivers.bmp). Formats follow the game's own files.
import type { Province } from "./types.ts";

export const DEFINITION_FILE = "map/definition.csv";
export const RAILWAYS_FILE = "map/railways.txt";
export const SUPPLY_FILE = "map/supply_nodes.txt";
export const ADJACENCIES_FILE = "map/adjacencies.csv";
export const PROVINCES_BMP = "map/provinces.bmp";
export const RIVERS_BMP = "map/rivers.bmp";
/** the painter's own record of strokes, so edits can be reopened */
export const PAINT_FILE = "kaiserwerk/map_paint.json";

// ---------------------------------------------------------------- definition.csv
export function writeDefinition(provinces: Province[]): string {
  const rows = ["0;0;0;0;land;false;unknown;0"];
  for (const p of [...provinces].sort((a, b) => a.id - b.id)) {
    if (p.id === 0) continue;
    rows.push(`${p.id};${p.rgb[0]};${p.rgb[1]};${p.rgb[2]};${p.kind};${p.coastal ? "true" : "false"};${p.terrain};${p.continent}`);
  }
  return rows.join("\n") + "\n";
}

// ---------------------------------------------------------------- railways and supply
export interface Railway {
  level: number;
  provinces: number[];
}

/** One line per railway: level, number of provinces, then the provinces in order. */
export function parseRailways(src: string): Railway[] {
  const out: Railway[] = [];
  for (const line of src.split(/\r?\n/)) {
    const t = line.replace(/#.*/, "").trim();
    if (!t) continue;
    const n = t.split(/\s+/).map(Number);
    if (n.some((x) => !Number.isFinite(x)) || n.length < 4) continue;
    out.push({ level: n[0], provinces: n.slice(2, 2 + n[1]) });
  }
  return out;
}
export const writeRailways = (rs: Railway[]) => rs.filter((r) => r.provinces.length >= 2).map((r) => `${r.level} ${r.provinces.length} ${r.provinces.join(" ")}`).join("\n") + "\n";

export interface SupplyNode {
  level: number;
  province: number;
}
export function parseSupply(src: string): SupplyNode[] {
  const out: SupplyNode[] = [];
  for (const line of src.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").trim().match(/^(\d+)\s+(\d+)$/);
    if (m) out.push({ level: Number(m[1]), province: Number(m[2]) });
  }
  return out;
}
export const writeSupply = (ns: SupplyNode[]) => ns.map((n) => `${n.level} ${n.province}`).join("\n") + "\n";

// ---------------------------------------------------------------- adjacencies.csv
export interface Adjacency {
  from: number;
  to: number;
  type: "sea" | "land" | "impassable" | "river_large";
  through: number;
  rule: string;
  comment: string;
  /** start_x;start_y;stop_x;stop_y as in the file */
  coords?: string;
}
export function parseAdjacencies(src: string): Adjacency[] {
  const out: Adjacency[] = [];
  for (const line of src.split(/\r?\n/).slice(1)) {
    const c = line.split(";");
    if (c.length < 4 || Number(c[0]) < 0) continue;
    out.push({ from: Number(c[0]), to: Number(c[1]), type: (c[2] || "sea") as Adjacency["type"], through: Number(c[3]), rule: c[8] ?? "", comment: c[9]?.trim() ?? "", coords: c.slice(4, 8).join(";") });
  }
  return out;
}
export function writeAdjacencies(a: Adjacency[]): string {
  const head = "From;To;Type;Through;start_x;start_y;stop_x;stop_y;adjacency_rule_name;Comment";
  const rows = a.map((x) => `${x.from};${x.to};${x.type};${x.through};${x.coords ?? "-1;-1;-1;-1"};${x.rule};${x.comment}`);
  return [head, ...rows, "-1;-1;;-1;-1;-1;-1;-1;-1"].join("\n") + "\n";
}

// ---------------------------------------------------------------- images
export interface Bitmap {
  width: number;
  height: number;
  bpp: 8 | 24;
  /** 8-bit only: rgb triples */
  palette: Uint8Array | null;
  /** top row first: bpp 8 = palette index per pixel; bpp 24 = rgb triples */
  data: Uint8Array;
}

export function readBmp(b: Uint8Array): Bitmap {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] !== 0x42 || b[1] !== 0x4d) throw new Error("Not a BMP file");
  const off = dv.getUint32(10, true);
  const hdr = dv.getUint32(14, true);
  const width = dv.getInt32(18, true);
  let height = dv.getInt32(22, true);
  const bpp = dv.getUint16(28, true);
  const comp = dv.getUint32(30, true);
  if (comp !== 0) throw new Error("Compressed BMP files are not supported");
  if (bpp !== 8 && bpp !== 24) throw new Error(`BMP with ${bpp} bits per pixel is not supported`);
  const bottomUp = height > 0;
  height = Math.abs(height);
  const bytesPer = bpp / 8;
  const stride = Math.ceil((width * bpp) / 32) * 4;
  let palette: Uint8Array | null = null;
  if (bpp === 8) {
    const used = dv.getUint32(46, true) || 256;
    palette = new Uint8Array(256 * 3);
    for (let i = 0; i < used; i++) {
      const o = 14 + hdr + i * 4;
      palette[i * 3] = b[o + 2];
      palette[i * 3 + 1] = b[o + 1];
      palette[i * 3 + 2] = b[o];
    }
  }
  const data = new Uint8Array(width * height * bytesPer);
  for (let y = 0; y < height; y++) {
    const src = off + (bottomUp ? height - 1 - y : y) * stride;
    const row = b.subarray(src, src + width * bytesPer);
    if (bpp === 24) for (let x = 0; x < width; x++) { data[(y * width + x) * 3] = row[x * 3 + 2]; data[(y * width + x) * 3 + 1] = row[x * 3 + 1]; data[(y * width + x) * 3 + 2] = row[x * 3]; }
    else data.set(row, y * width);
  }
  return { width, height, bpp: bpp as 8 | 24, palette, data };
}

export function writeBmp(bm: Bitmap): Uint8Array {
  const { width, height, bpp } = bm;
  const stride = Math.ceil((width * bpp) / 32) * 4;
  const palBytes = bpp === 8 ? 1024 : 0;
  const off = 54 + palBytes;
  const out = new Uint8Array(off + stride * height);
  const dv = new DataView(out.buffer);
  out[0] = 0x42; out[1] = 0x4d;
  dv.setUint32(2, out.length, true);
  dv.setUint32(10, off, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, width, true);
  dv.setInt32(22, height, true);
  dv.setUint16(26, 1, true);
  dv.setUint16(28, bpp, true);
  dv.setUint32(34, stride * height, true);
  dv.setUint32(38, 2835, true);
  dv.setUint32(42, 2835, true);
  dv.setUint32(46, bpp === 8 ? 256 : 0, true);
  if (bpp === 8) for (let i = 0; i < 256; i++) { out[54 + i * 4] = bm.palette![i * 3 + 2]; out[55 + i * 4] = bm.palette![i * 3 + 1]; out[56 + i * 4] = bm.palette![i * 3]; }
  for (let y = 0; y < height; y++) {
    const dst = off + (height - 1 - y) * stride;
    if (bpp === 24) for (let x = 0; x < width; x++) { const s = (y * width + x) * 3; out[dst + x * 3] = bm.data[s + 2]; out[dst + x * 3 + 1] = bm.data[s + 1]; out[dst + x * 3 + 2] = bm.data[s]; }
    else out.set(bm.data.subarray(y * width, (y + 1) * width), dst);
  }
  return out;
}

/** provinces.bmp: every province id painted in the province's own colour. */
export function provincesBitmap(ids: Uint16Array, width: number, height: number, provinces: Province[]): Bitmap {
  const col = new Map(provinces.map((p) => [p.id, p.rgb]));
  const data = new Uint8Array(width * height * 3);
  for (let i = 0; i < ids.length; i++) {
    const c = col.get(ids[i]) ?? [0, 0, 0];
    data[i * 3] = c[0];
    data[i * 3 + 1] = c[1];
    data[i * 3 + 2] = c[2];
  }
  return { width, height, bpp: 24, palette: null, data };
}

// ---------------------------------------------------------------- strokes
export interface ProvinceStroke {
  /** province id painted */
  id: number;
  radius: number;
  /** only pixels of this province were taken (0 = any) */
  only?: number;
  /** centre points, map pixels */
  pts: [number, number][];
}
export interface River {
  /** 3 (thin) .. 11 (wide): the palette index the game reads as width */
  width: number;
  pts: [number, number][];
}
export interface PaintRecord {
  strokes: ProvinceStroke[];
  rivers: River[];
}
export const emptyPaint = (): PaintRecord => ({ strokes: [], rivers: [] });

export function parsePaint(src: string | null): PaintRecord {
  if (!src) return emptyPaint();
  try {
    const j = JSON.parse(src) as Partial<PaintRecord>;
    return { strokes: j.strokes ?? [], rivers: j.rivers ?? [] };
  } catch {
    return emptyPaint();
  }
}

/** Stamp a disc of `id` at each point, joined by straight lines. `only` limits what may be overwritten. */
export function applyStroke(ids: Uint16Array, w: number, h: number, s: ProvinceStroke, keepArg?: (existing: number) => boolean): void {
  const keep = keepArg ?? (s.only ? (e: number) => e === s.only : undefined);
  const stamp = (cx: number, cy: number) => {
    const r = s.radius;
    for (let y = Math.max(0, Math.round(cy - r)); y <= Math.min(h - 1, Math.round(cy + r)); y++)
      for (let x = Math.round(cx - r); x <= Math.round(cx + r); x++) {
        const xx = ((x % w) + w) % w;
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        const i = y * w + xx;
        if (!keep || keep(ids[i])) ids[i] = s.id;
      }
  };
  s.pts.forEach((p, i) => {
    if (i === 0) return stamp(p[0], p[1]);
    const q = s.pts[i - 1];
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.max(1, s.radius / 2)));
    for (let k = 1; k <= n; k++) stamp(q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n);
  });
  if (s.pts.length === 1) stamp(s.pts[0][0], s.pts[0][1]);
}

/** The game's river palette: 0 source, 1 flows in, 2 flows out, 3-11 widths, 255 background. */
export const RIVER_PALETTE: [number, number, number][] = [
  [0, 255, 0], [255, 0, 0], [255, 252, 0], [0, 225, 255], [0, 200, 255], [0, 150, 255], [0, 100, 255], [0, 0, 255], [0, 0, 225], [0, 0, 200], [0, 0, 150], [0, 0, 100],
];
export function riverPalette(): Uint8Array {
  const p = new Uint8Array(768).fill(0);
  RIVER_PALETTE.forEach((c, i) => p.set(c, i * 3));
  p.set([122, 122, 122], 255 * 3);
  return p;
}

/** Draw a river on an 8-bit river image: a source pixel, a line of the chosen width, and an end pixel. */
export function drawRiver(img: Bitmap, r: River): void {
  const { width: w, height: h, data } = img;
  const put = (x: number, y: number, v: number) => {
    if (x >= 0 && x < w && y >= 0 && y < h) data[y * w + x] = v;
  };
  const pts = r.pts.map(([x, y]) => [Math.round(x), Math.round(y)] as [number, number]);
  for (let i = 1; i < pts.length; i++) {
    let [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      put(x0, y0, r.width);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  if (pts.length) put(pts[0][0], pts[0][1], 0);
}

/** Read a definition.csv back (for a mod that changes it). State is filled in by the caller. */
export function parseDefinition(src: string): Province[] {
  const out: Province[] = [];
  for (const line of src.split(/\r?\n/)) {
    const c = line.split(";");
    const id = Number(c[0]);
    if (c.length < 8 || !Number.isInteger(id) || id <= 0) continue;
    out.push({ id, rgb: [Number(c[1]), Number(c[2]), Number(c[3])], kind: (c[4] as Province["kind"]) || "land", coastal: c[5] === "true", terrain: c[6] || "unknown", continent: Number(c[7]) || 0, state: 0 });
  }
  return out;
}
