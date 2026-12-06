// Map labels: country names on the political map, state names on the state map.
// Anchors are computed once from the province raster; drawing is a 2D canvas overlay.
import type { MapMeta } from "../../shared/types";
import type { MapRenderer } from "./renderer";

export interface Label {
  tag?: string;
  text: string;
  x: number;
  y: number;
  /** pixel area, used for font size */
  area: number;
}

type Geo = { sx: Float64Array; sy: Float64Array; n: Uint32Array };

function stateCentre(provs: number[], g: Geo) {
  let x = 0, y = 0, n = 0;
  for (const p of provs) {
    x += g.sx[p];
    y += g.sy[p];
    n += g.n[p];
  }
  return n ? { x: x / n, y: y / n, n } : null;
}

export function stateLabels(meta: MapMeta, g: Geo): Label[] {
  const out: Label[] = [];
  for (const s of meta.states) {
    const c = stateCentre(s.provinces, g);
    if (c) out.push({ text: s.name, x: c.x, y: c.y, area: c.n });
  }
  return out;
}

export function countryLabels(meta: MapMeta, g: Geo): Label[] {
  const byOwner = new Map<string, { x: number; y: number; n: number; core: boolean }[]>();
  for (const s of meta.states) {
    if (!s.owner) continue;
    const c = stateCentre(s.provinces, g);
    if (!c) continue;
    const list = byOwner.get(s.owner) ?? [];
    list.push({ ...c, core: s.cores.includes(s.owner) });
    byOwner.set(s.owner, list);
  }
  const names = new Map(meta.countries.map((c) => [c.tag, c.name]));
  const out: Label[] = [];
  for (const [tag, all] of byOwner) {
    // Put the label on the homeland (core states), not on colonies.
    let parts = all.some((p) => p.core) ? all.filter((p) => p.core) : all;
    const centre = (ps: typeof parts) => {
      const n = ps.reduce((a, p) => a + p.n, 0);
      return { x: ps.reduce((a, p) => a + p.x * p.n, 0) / n, y: ps.reduce((a, p) => a + p.y * p.n, 0) / n, n };
    };
    let c = centre(parts);
    // Drop far-away outliers (Alaska, islands) once.
    const dist = (p: { x: number; y: number }) => Math.hypot(p.x - c.x, p.y - c.y);
    const mean = parts.reduce((a, p) => a + dist(p) * p.n, 0) / c.n;
    const near = parts.filter((p) => dist(p) <= mean * 1.6 + 20);
    if (near.length) {
      parts = near;
      c = centre(parts);
    }
    // Snap to the nearest state centre so the label never sits in the sea.
    let best = parts[0];
    for (const p of parts) if (dist(p) < dist(best)) best = p;
    const total = all.reduce((a, p) => a + p.n, 0);
    out.push({ tag, text: (names.get(tag) ?? tag).toUpperCase(), x: (c.x + best.x) / 2, y: (c.y + best.y) / 2, area: Math.min(total, c.n * 1.2) });
  }
  return out;
}

export function drawLabels(ctx: CanvasRenderingContext2D, r: MapRenderer, labels: Label[], kind: "country" | "state") {
  const dpr = window.devicePixelRatio || 1;
  const { width, height } = ctx.canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const zoom = r.view.zoom / dpr;
  const w = width / dpr;
  const h = height / dpr;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const placed: [number, number, number, number][] = [];
  const sorted = [...labels].sort((a, b) => b.area - a.area);
  for (const l of sorted) {
    const size = kind === "country" ? Math.sqrt(l.area) * zoom * 0.16 : Math.sqrt(l.area) * zoom * 0.2;
    if (size < (kind === "country" ? 9 : 10)) continue;
    const px = Math.min(size, kind === "country" ? 44 : 18);
    const [sx, sy] = r.toScreen(l.x, l.y);
    if (sx < -200 || sx > w + 200 || sy < -50 || sy > h + 50) continue;
    ctx.font = `500 ${px}px "Spectral SC", serif`;
    const tw = ctx.measureText(l.text).width + (kind === "country" ? l.text.length * px * 0.12 : 0);
    const box: [number, number, number, number] = [sx - tw / 2, sy - px / 2, sx + tw / 2, sy + px / 2];
    if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    placed.push(box);
    if (kind === "country") ctx.letterSpacing = `${(px * 0.12).toFixed(1)}px`;
    else ctx.letterSpacing = "0px";
    ctx.lineWidth = Math.max(2, px * 0.18);
    ctx.strokeStyle = "rgba(12,23,41,0.75)";
    ctx.fillStyle = kind === "country" ? "rgba(239,230,210,0.95)" : "rgba(239,230,210,0.9)";
    ctx.strokeText(l.text, sx, sy);
    ctx.fillText(l.text, sx, sy);
  }
}
