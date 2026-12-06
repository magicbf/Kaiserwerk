import type { MapMeta } from "../../shared/types";

export type MapMode = "political" | "states" | "provinces" | "terrain" | "population" | "resources" | "regions" | "continents";

export const MODES: { id: MapMode; label: string }[] = [
  { id: "political", label: "Political" },
  { id: "states", label: "States" },
  { id: "provinces", label: "Provinces" },
  { id: "terrain", label: "Terrain" },
  { id: "population", label: "Population" },
  { id: "resources", label: "Resources" },
  { id: "regions", label: "Strategic regions" },
  { id: "continents", label: "Continents" },
];

const SEA: [number, number, number] = [0x3b, 0x52, 0x66];
const LAKE: [number, number, number] = [0x4f, 0x6d, 0x86];

export const TERRAIN_COLORS: Record<string, [number, number, number]> = {
  plains: [170, 178, 112],
  forest: [74, 112, 70],
  hills: [160, 128, 84],
  mountain: [124, 108, 98],
  desert: [214, 190, 128],
  marsh: [92, 120, 110],
  jungle: [48, 104, 60],
  urban: [176, 120, 120],
  ocean: SEA,
  lakes: LAKE,
  unknown: [110, 110, 110],
};

/** Deterministic muted colour for an integer key. */
export function hashColor(n: number, sat = 0.38, val = 0.72): [number, number, number] {
  let x = (n * 2654435761) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  const h = (x % 360) / 360;
  const s = sat + ((x >>> 9) % 20) / 100;
  const v = val + ((x >>> 17) % 16) / 100 - 0.08;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][((i % 6) + 6) % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/** Steel -> gold -> crimson ramp, t in 0..1 */
export function ramp(t: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [42, 64, 96]],
    [0.35, [111, 155, 209]],
    [0.7, [201, 162, 74]],
    [1, [179, 38, 46]],
  ];
  t = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, a] = stops[i - 1];
      const [t1, b] = stops[i];
      const k = (t - t0) / (t1 - t0);
      return [0, 1, 2].map((j) => Math.round(a[j] + (b[j] - a[j]) * k)) as [number, number, number];
    }
  }
  return stops[stops.length - 1][1];
}
export const RAMP_CSS = "linear-gradient(90deg, rgb(42,64,96), rgb(111,155,209) 35%, rgb(201,162,74) 70%, rgb(179,38,46))";

export interface Derived {
  ownerIndex: Map<string, number>;
  stateById: Map<number, MapMeta["states"][number]>;
  regionOfProv: Map<number, number>;
  maxId: number;
  popMax: number;
  resMax: number;
}

export function derive(meta: MapMeta): Derived {
  const ownerIndex = new Map<string, number>();
  meta.countries.forEach((c, i) => ownerIndex.set(c.tag, i + 1));
  const regionOfProv = new Map<number, number>();
  for (const r of meta.strategicRegions) for (const p of r.provinces) regionOfProv.set(p, r.id);
  let popMax = 1;
  let resMax = 1;
  for (const s of meta.states) {
    popMax = Math.max(popMax, s.manpower);
    resMax = Math.max(resMax, Object.values(s.resources).reduce((a, b) => a + b, 0));
  }
  return {
    ownerIndex,
    stateById: new Map(meta.states.map((s) => [s.id, s])),
    regionOfProv,
    maxId: meta.provinces.reduce((m, p) => Math.max(m, p.id), 0),
    popMax,
    resMax,
  };
}

export function buildInfo(meta: MapMeta, d: Derived, size: number): Uint8Array {
  const out = new Uint8Array(size * 4);
  for (const p of meta.provinces) {
    const o = p.id * 4;
    out[o] = p.state >> 8;
    out[o + 1] = p.state & 255;
    let owner = 0;
    if (p.kind !== "land") owner = 65535;
    else {
      const s = d.stateById.get(p.state);
      if (s?.owner) owner = d.ownerIndex.get(s.owner) ?? 0;
    }
    out[o + 2] = owner >> 8;
    out[o + 3] = owner & 255;
  }
  // id 0 (no province) counts as water so it never draws country borders
  out[2] = 255;
  out[3] = 255;
  return out;
}

export function buildColors(meta: MapMeta, d: Derived, mode: MapMode, size: number): Uint8Array {
  const out = new Uint8Array(size * 4);
  const colorOf = new Map(meta.countries.map((c) => [c.tag, c.color]));
  const water = (kind: string, id: number): [number, number, number] => {
    const base = kind === "lake" ? LAKE : SEA;
    const j = ((id * 7919) % 9) - 4;
    return [base[0] + j, base[1] + j, base[2] + j];
  };
  for (const p of meta.provinces) {
    let c: [number, number, number];
    const s = d.stateById.get(p.state);
    if (mode === "provinces") c = p.rgb;
    else if (mode === "terrain") c = TERRAIN_COLORS[p.terrain] ?? TERRAIN_COLORS.unknown;
    else if (mode === "regions") c = hashColor(d.regionOfProv.get(p.id) ?? 0, 0.3, p.kind === "land" ? 0.72 : 0.52);
    else if (p.kind !== "land") c = water(p.kind, p.id);
    else if (mode === "political") c = (s?.owner && colorOf.get(s.owner)) || [96, 96, 96];
    else if (mode === "states") c = s ? hashColor(s.id) : [96, 96, 96];
    else if (mode === "population") c = s ? ramp(Math.log10(1 + s.manpower) / Math.log10(1 + d.popMax)) : [60, 60, 60];
    else if (mode === "resources") {
      const total = s ? Object.values(s.resources).reduce((a, b) => a + b, 0) : 0;
      c = total > 0 ? ramp(0.15 + 0.85 * Math.sqrt(total / d.resMax)) : [70, 82, 100];
    } else if (mode === "continents") c = hashColor(p.continent * 97 + 3, 0.35, 0.7);
    else c = [96, 96, 96];
    const o = p.id * 4;
    out[o] = c[0];
    out[o + 1] = c[1];
    out[o + 2] = c[2];
    out[o + 3] = 255;
  }
  return out;
}

/** Per-province pixel centre and bounds, from one pass over the raster. */
export function provinceGeometry(ids: Uint16Array, w: number, h: number, maxId: number) {
  const sx = new Float64Array(maxId + 1);
  const sy = new Float64Array(maxId + 1);
  const n = new Uint32Array(maxId + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const id = ids[row + x];
      sx[id] += x;
      sy[id] += y;
      n[id]++;
    }
  }
  return { sx, sy, n };
}
