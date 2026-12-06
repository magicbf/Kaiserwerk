// Builds the province-ID raster and the map metadata from the game files. Read-only.
// Mirrors src-tauri/src/map.rs.
import fs from "node:fs";
import path from "node:path";
import {
  get,
  getAll,
  getBlock,
  getNum,
  getStr,
  isBlock,
  items,
  parse,
  parseColor,
  parseLocalisation,
  type Block,
} from "../shared/script.ts";
import type { CountryInfo, MapMeta, Province, ProvinceKind, StateInfo } from "../shared/types.ts";

export interface ProvinceRaster {
  width: number;
  height: number;
  /** province id per pixel, rows top to bottom */
  ids: Uint16Array;
}

const read = (p: string) => fs.readFileSync(p, "utf8");

export function readDefinitions(game: string) {
  const provinces: Province[] = [];
  const terrains = new Set<string>();
  for (const line of read(path.join(game, "map", "definition.csv")).split(/\r?\n/)) {
    const f = line.split(";");
    if (f.length < 8 || !/^\d+$/.test(f[0])) continue;
    const id = Number(f[0]);
    if (id === 0) continue;
    const kind = (f[4] as ProvinceKind) ?? "land";
    terrains.add(f[6]);
    provinces.push({
      id,
      rgb: [Number(f[1]), Number(f[2]), Number(f[3])],
      kind: kind === "sea" || kind === "lake" ? kind : "land",
      coastal: f[5] === "true",
      terrain: f[6],
      continent: Number(f[7]) || 0,
      state: 0,
    });
  }
  return { provinces, terrains: [...terrains].sort() };
}

export function readBmp24(file: string): { width: number; height: number; topDown: boolean; offset: number; buf: Buffer } {
  const buf = fs.readFileSync(file);
  if (buf.toString("latin1", 0, 2) !== "BM") throw new Error(`${file} is not a BMP`);
  const offset = buf.readUInt32LE(10);
  const width = buf.readInt32LE(18);
  const rawH = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);
  if (bpp !== 24) throw new Error(`${file}: expected 24-bit BMP, got ${bpp}-bit`);
  return { width, height: Math.abs(rawH), topDown: rawH < 0, offset, buf };
}

export function buildRaster(game: string, provinces: Province[]): ProvinceRaster {
  const bmp = readBmp24(path.join(game, "map", "provinces.bmp"));
  const { width, height, buf, offset, topDown } = bmp;
  // 24-bit colour -> id lookup. A flat table is fastest: 16M entries * 2 bytes = 32 MB.
  const lut = new Uint16Array(1 << 24);
  for (const p of provinces) lut[(p.rgb[0] << 16) | (p.rgb[1] << 8) | p.rgb[2]] = p.id;
  const ids = new Uint16Array(width * height);
  const stride = Math.ceil((width * 3) / 4) * 4;
  for (let y = 0; y < height; y++) {
    const srcRow = topDown ? y : height - 1 - y;
    let o = offset + srcRow * stride;
    const dst = y * width;
    for (let x = 0; x < width; x++, o += 3) {
      ids[dst + x] = lut[(buf[o + 2] << 16) | (buf[o + 1] << 8) | buf[o]];
    }
  }
  return { width, height, ids };
}

function loadLocalisation(game: string): Map<string, string> {
  const loc = new Map<string, string>();
  const dir = path.join(game, "localisation", "english");
  for (const f of ["state_names_l_english.yml", "countries_l_english.yml"]) {
    try {
      parseLocalisation(read(path.join(dir, f)), loc);
    } catch {
      /* missing file */
    }
  }
  return loc;
}

function numMap(b: Block | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!b) return out;
  for (const e of b.entries) if (e.key && typeof e.value === "string" && !/^\d+$/.test(e.key)) out[e.key] = Number(e.value);
  return out;
}

export function readStates(game: string, loc: Map<string, string>): StateInfo[] {
  const dir = path.join(game, "history", "states");
  const states: StateInfo[] = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".txt")) continue;
    const root = parse(read(path.join(dir, f)));
    for (const sv of getAll(root, "state")) {
      if (!isBlock(sv)) continue;
      const id = getNum(sv, "id");
      if (id === undefined) continue;
      const hist = getBlock(sv, "history");
      const locKey = getStr(sv, "name") ?? `STATE_${id}`;
      const vps: [number, number][] = [];
      for (const v of getAll(hist, "victory_points")) {
        if (isBlock(v)) {
          const n = items(v).map(Number);
          for (let i = 0; i + 1 < n.length; i += 2) vps.push([n[i], n[i + 1]]);
        }
      }
      const buildingsBlock = getBlock(hist, "buildings");
      const provinceBuildings: Record<string, Record<string, number>> = {};
      for (const e of buildingsBlock?.entries ?? []) {
        if (e.key && /^\d+$/.test(e.key) && isBlock(e.value)) provinceBuildings[e.key] = numMap(e.value);
      }
      states.push({
        id,
        name: loc.get(locKey) ?? locKey,
        locKey,
        file: `history/states/${f}`,
        owner: getStr(hist, "owner") ?? null,
        controller: getStr(hist, "controller") ?? null,
        cores: getAll(hist, "add_core_of").filter((x): x is string => typeof x === "string"),
        claims: getAll(hist, "add_claim_by").filter((x): x is string => typeof x === "string"),
        manpower: getNum(sv, "manpower") ?? 0,
        category: getStr(sv, "state_category") ?? null,
        provinces: items(getBlock(sv, "provinces")).map(Number),
        victoryPoints: vps,
        buildings: numMap(buildingsBlock),
        provinceBuildings,
        resources: numMap(getBlock(sv, "resources")),
        impassable: getStr(sv, "impassable") === "yes",
      });
    }
  }
  return states.sort((a, b) => a.id - b.id);
}

export function readCountries(game: string, loc: Map<string, string>): CountryInfo[] {
  const tagFiles = new Map<string, string>();
  const tagDir = path.join(game, "common", "country_tags");
  for (const f of fs.readdirSync(tagDir)) {
    if (!f.endsWith(".txt")) continue;
    for (const e of parse(read(path.join(tagDir, f))).entries) {
      if (e.key && /^[A-Z0-9]{3}$/.test(e.key) && typeof e.value === "string") tagFiles.set(e.key, e.value);
    }
  }
  // colors.txt holds the map colour; fall back to the country file's own colour.
  const colors = new Map<string, [number, number, number]>();
  try {
    for (const e of parse(read(path.join(game, "common", "countries", "colors.txt"))).entries) {
      if (e.key && isBlock(e.value)) {
        const c = parseColor(get(e.value, "color"));
        if (c) colors.set(e.key, c);
      }
    }
  } catch {
    /* no colors.txt */
  }
  const out: CountryInfo[] = [];
  for (const [tag, rel] of tagFiles) {
    let color = colors.get(tag);
    if (!color) {
      try {
        color = parseColor(get(parse(read(path.join(game, "common", rel))), "color"));
      } catch {
        /* missing country file */
      }
    }
    out.push({ tag, name: loc.get(tag) ?? loc.get(`${tag}_DEF`) ?? tag, color: color ?? [128, 128, 128], file: `common/${rel}` });
  }
  return out.sort((a, b) => a.tag.localeCompare(b.tag));
}

function readStrategicRegions(game: string) {
  const dir = path.join(game, "map", "strategicregions");
  const out: MapMeta["strategicRegions"] = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".txt")) continue;
    for (const v of getAll(parse(read(path.join(dir, f))), "strategic_region")) {
      if (!isBlock(v)) continue;
      out.push({ id: getNum(v, "id") ?? 0, name: getStr(v, "name") ?? f, provinces: items(getBlock(v, "provinces")).map(Number) });
    }
  }
  return out.sort((a, b) => a.id - b.id);
}

function readContinents(game: string): string[] {
  try {
    return items(getBlock(parse(read(path.join(game, "map", "continent.txt"))), "continents"));
  } catch {
    return [];
  }
}

export function buildMap(game: string): { meta: MapMeta; raster: ProvinceRaster } {
  const t0 = performance.now();
  const loc = loadLocalisation(game);
  const { provinces, terrains } = readDefinitions(game);
  const raster = buildRaster(game, provinces);
  const states = readStates(game, loc);
  const byId = new Map(provinces.map((p) => [p.id, p]));
  for (const s of states) for (const pid of s.provinces) {
    const p = byId.get(pid);
    if (p) p.state = s.id;
  }
  const meta: MapMeta = {
    width: raster.width,
    height: raster.height,
    provinces,
    states,
    countries: readCountries(game, loc),
    strategicRegions: readStrategicRegions(game),
    terrains,
    continents: readContinents(game),
    buildMs: 0,
  };
  meta.buildMs = Math.round(performance.now() - t0);
  return { meta, raster };
}
