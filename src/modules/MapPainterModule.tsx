// Map painter: paint terrain and province types, reshape provinces with a brush, draw rivers,
// railways, supply hubs, sea/land crossings and move provinces between states. Everything is saved into the mod.
import { Building2, Check, Eraser, Gem, Star, Hammer, MousePointer2, Paintbrush, Plus, Route, Spline, Train, Trash2, Undo2, Waves, Warehouse, Waypoints, Minus, Layers } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toBase64 } from "../../shared/flag";
import {
  ADJACENCIES_FILE, DEFINITION_FILE, PAINT_FILE, PROVINCES_BMP, RAILWAYS_FILE, RIVERS_BMP, SUPPLY_FILE,
  applyStroke, drawRiver, parseAdjacencies, parseDefinition, parsePaint, parseRailways, parseSupply, provincesBitmap, readBmp, riverPalette, writeAdjacencies, writeBmp, writeDefinition, writeRailways, writeSupply,
  type Adjacency, type PaintRecord, type ProvinceStroke, type River, type SupplyNode,
} from "../../shared/mapfiles";
import type { MapMeta, Province } from "../../shared/types";
import { api } from "../lib/api";
import { useProject } from "../lib/project";
import * as se from "../../shared/stateEdit";
import { RESOURCES, STATE_BUILDINGS, useStateOps } from "../lib/stateOps";
import { useApp, type MapData } from "../lib/store";
import { useWorld } from "../lib/world";
import { buildColors, buildInfo, derive, provinceGeometry, TERRAIN_COLORS, type MapMode } from "../map/modes";
import { MapRenderer } from "../map/renderer";

type Tool = "inspect" | "terrain" | "kind" | "shape" | "river" | "rail" | "supply" | "cross" | "state" | "resource" | "building" | "vp";
const TOOLS: { id: Tool; label: string; icon: typeof Paintbrush; hint: string }[] = [
  { id: "inspect", label: "Look", icon: MousePointer2, hint: "Click a province to see it" },
  { id: "terrain", label: "Terrain", icon: Paintbrush, hint: "Drag over provinces to give them the chosen terrain" },
  { id: "kind", label: "Land / sea", icon: Waves, hint: "Drag over provinces to make them land, sea or lake" },
  { id: "shape", label: "Reshape", icon: Spline, hint: "Paint pixels with a brush: the province you pick grows where you paint" },
  { id: "river", label: "Rivers", icon: Route, hint: "Click along the river, then press Finish" },
  { id: "rail", label: "Railways", icon: Train, hint: "Click provinces in order, then press Finish" },
  { id: "supply", label: "Supply hubs", icon: Warehouse, hint: "Click a province to add or remove a supply hub" },
  { id: "cross", label: "Crossings", icon: Waypoints, hint: "Click two provinces to link them (straits, canals)" },
  { id: "resource", label: "Resources", icon: Gem, hint: "Click a state to set how much of the chosen resource it has" },
  { id: "building", label: "Buildings", icon: Building2, hint: "Click a state to set the level of the chosen building" },
  { id: "vp", label: "Victory points", icon: Star, hint: "Click a province to give it victory points" },
  { id: "state", label: "State borders", icon: Layers, hint: "Pick a state, then drag over provinces to move them into it" },
];
const KINDS = ["land", "sea", "lake"] as const;
const RIVER_WIDTHS = [[3, "Stream"], [5, "Small"], [7, "Medium"], [9, "Large"], [11, "Great"]] as const;
const fmt = (n: number) => n.toLocaleString("en-US");

export function MapPainterModule() {
  const { map, mapLoading, mapError, loadMap, settings } = useApp();
  const world = useWorld();
  useEffect(() => {
    if (settings.gamePath) loadMap();
  }, [settings.gamePath, loadMap]);
  if (!settings.gamePath) return <div className="empty"><div className="inner"><h2>No game selected</h2><p>Pick your Hearts of Iron IV install under Game &amp; DLCs first.</p></div></div>;
  if (mapError) return <div className="empty"><div className="inner"><h2>Could not load the map</h2><p className="mono">{mapError}</p></div></div>;
  if (!map || !world || mapLoading) return <div className="empty"><div className="inner"><div className="spinner" /><h2>Reading your map</h2></div></div>;
  return <Painter data={map} meta={world} />;
}

function Painter({ data, meta }: { data: MapData; meta: MapMeta }) {
  const game = useApp().settings.gamePath!;
  const p = useProject();
  const editable = !!p.mod;
  const ops = useStateOps(meta);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rendRef = useRef<MapRenderer | null>(null);
  const work = useMemo(() => Uint16Array.from(data.ids), [data.ids]);
  const [gen, setGen] = useState(0);
  const [geoRev, setGeoRev] = useState(0);
  const [tool, setTool] = useState<Tool>("inspect");
  const [mode, setMode] = useState<MapMode>("terrain");
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [selId, setSelId] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // ---- province table: the game's, with this mod's definition.csv applied
  const defText = p.current(DEFINITION_FILE);
  const provs = useMemo<Province[]>(() => {
    if (!defText) return meta.provinces;
    const state = new Map(meta.provinces.map((x) => [x.id, x.state]));
    return parseDefinition(defText).map((x) => ({ ...x, state: state.get(x.id) ?? 0 }));
  }, [defText, meta.provinces]);
  const provById = useMemo(() => new Map(provs.map((x) => [x.id, x])), [provs]);
  const view = useMemo<MapMeta>(() => ({ ...meta, provinces: provs }), [meta, provs]);
  const d = useMemo(() => derive(view), [view]);
  const maxId = d.maxId;

  // ---- strokes and rivers recorded in the mod
  const paintText = p.current(PAINT_FILE);
  const paint = useMemo(() => parsePaint(paintText), [paintText]);
  const replayed = useRef(0);
  useEffect(() => {
    // Rebuild the working raster from the game's own, then replay every saved stroke.
    work.set(data.ids);
    for (const s of paint.strokes) applyStroke(work, meta.width, meta.height, s);
    replayed.current = paint.strokes.length;
    rendRef.current?.patchIds(work, 0, 0, meta.width, meta.height);
    setGeoRev((g) => g + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paint.strokes, work]);
  const geo = useMemo(() => provinceGeometry(work, meta.width, meta.height, Math.max(maxId, 1)), [work, meta.width, meta.height, maxId, geoRev]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- text files, the mod's copy or else the game's
  const [vanilla, setVanilla] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    (async () => {
      const o: Record<string, string> = {};
      for (const rel of [RAILWAYS_FILE, SUPPLY_FILE, ADJACENCIES_FILE]) o[rel] = await api.gameReadFile(game, rel).catch(() => "");
      if (live) setVanilla(o);
    })();
    return () => { live = false; };
  }, [game]);
  const textOf = (rel: string) => p.current(rel) ?? vanilla[rel] ?? "";
  const rails = useMemo(() => parseRailways(textOf(RAILWAYS_FILE)), [p.revision, vanilla]); // eslint-disable-line react-hooks/exhaustive-deps
  const supply = useMemo(() => parseSupply(textOf(SUPPLY_FILE)), [p.revision, vanilla]); // eslint-disable-line react-hooks/exhaustive-deps
  const adj = useMemo(() => parseAdjacencies(textOf(ADJACENCIES_FILE)), [p.revision, vanilla]); // eslint-disable-line react-hooks/exhaustive-deps
  const vanillaRailKeys = useMemo(() => new Set(parseRailways(vanilla[RAILWAYS_FILE] ?? "").map((r) => `${r.level}:${r.provinces.join(",")}`)), [vanilla]);
  const vanillaAdjKeys = useMemo(() => new Set(parseAdjacencies(vanilla[ADJACENCIES_FILE] ?? "").map((a) => `${a.from}:${a.to}`)), [vanilla]);
  const myRails = rails.filter((r) => !vanillaRailKeys.has(`${r.level}:${r.provinces.join(",")}`));
  const myAdj = adj.filter((a) => !vanillaAdjKeys.has(`${a.from}:${a.to}`));

  // ---- tool options
  const [terrain, setTerrain] = useState("plains");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("land");
  const [brush, setBrush] = useState(6);
  const [target, setTarget] = useState(0);
  const [takeFrom, setTakeFrom] = useState(0);
  const [riverW, setRiverW] = useState(5);
  const [railLevel, setRailLevel] = useState(2);
  const [supplyLevel, setSupplyLevel] = useState(1);
  const [crossKind, setCrossKind] = useState<"sea" | "land">("sea");
  const [stateTarget, setStateTarget] = useState(0);
  const [railErase, setRailErase] = useState(false);
  const [resource, setResource] = useState(RESOURCES[0]);
  const [amount, setAmount] = useState(12);
  const [building, setBuilding] = useState(STATE_BUILDINGS[0]);
  const [level, setLevel2] = useState(3);
  const [vpValue, setVpValue] = useState(5);
  const [chain, setChain] = useState<number[]>([]);
  const [riverPts, setRiverPts] = useState<[number, number][]>([]);
  const [crossA, setCrossA] = useState(0);
  const terrains = meta.terrains.length ? meta.terrains : Object.keys(TERRAIN_COLORS);

  // ---- renderer
  useEffect(() => {
    const canvas = canvasRef.current!;
    let r: MapRenderer;
    try {
      r = new MapRenderer(canvas, work, meta.width, meta.height, 65535);
    } catch (e) {
      setNote(String(e));
      return;
    }
    rendRef.current = r;
    r.resize();
    r.centerOn(meta.width * 0.53, meta.height * 0.27, Math.max((canvas.height / meta.height) * 2.2, 0.6));
    setGen((g) => g + 1);
    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas);
    const c = canvas;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = c.getBoundingClientRect();
      r.zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0015));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => { c.removeEventListener("wheel", onWheel); ro.disconnect(); r.dispose(); rendRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work]);

  useEffect(() => {
    const r = rendRef.current;
    if (!r) return;
    r.setInfo(buildInfo(view, d, r.lutSize));
    r.setColors(buildColors(view, d, mode, r.lutSize));
  }, [view, d, mode, gen]);

  // ---- overlay: rivers, railways, supply hubs, crossings
  const centre = useCallback((id: number): [number, number] | null => (geo.n[id] ? [geo.sx[id] / geo.n[id], geo.sy[id] / geo.n[id]] : null), [geo]);
  const drawOverlay = useCallback(() => {
    const r = rendRef.current;
    const oc = overlayRef.current;
    const c = canvasRef.current;
    if (!r || !oc || !c) return;
    if (oc.width !== c.width || oc.height !== c.height) { oc.width = c.width; oc.height = c.height; }
    const g = oc.getContext("2d")!;
    g.clearRect(0, 0, oc.width, oc.height);
    const dpr = window.devicePixelRatio || 1;
    const pt = (x: number, y: number) => { const [sx, sy] = r.toScreen(x, y); return [sx * dpr, sy * dpr] as const; };
    const line = (pts: [number, number][], style: string, w: number, dash: number[] = []) => {
      g.strokeStyle = style; g.lineWidth = w * dpr; g.setLineDash(dash.map((x) => x * dpr)); g.beginPath();
      pts.forEach(([x, y], i) => { const [sx, sy] = pt(x, y); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
      g.stroke();
    };
    const zoomOk = r.view.zoom > 0.5;
    if (zoomOk) {
      for (const rv of paint.rivers) line(rv.pts, "rgba(90,170,255,0.95)", 1 + rv.width / 4);
      for (const rw of rails) {
        const pts = rw.provinces.map(centre).filter((x): x is [number, number] => !!x);
        if (pts.length > 1 && r.view.zoom > 1) line(pts, rw.level >= 4 ? "#f2d27a" : rw.level >= 2 ? "#e8e8e8" : "#a9a9a9", 1.2 + rw.level * 0.3, [5, 3]);
      }
      for (const a of adj) {
        const A = centre(a.from), B = centre(a.to);
        if (A && B && r.view.zoom > 1) line([A, B], a.type === "sea" ? "#58c0ff" : "#ff9c58", 1.4, [2, 3]);
      }
      g.fillStyle = "#c9a24a";
      for (const s of supply) {
        const c0 = centre(s.province);
        if (!c0) continue;
        const [sx, sy] = pt(c0[0], c0[1]);
        const sz = (4 + s.level * 2) * dpr;
        g.beginPath(); g.moveTo(sx, sy - sz); g.lineTo(sx + sz, sy); g.lineTo(sx, sy + sz); g.lineTo(sx - sz, sy); g.closePath(); g.fill();
        g.strokeStyle = "#0c1729"; g.lineWidth = dpr; g.stroke();
      }
    }
    if (riverPts.length) { line(riverPts, "#ffffff", 2, [4, 3]); }
    if (chain.length) {
      const pts = chain.map(centre).filter((x): x is [number, number] => !!x);
      line(pts, "#ffffff", 2.5, [6, 4]);
      for (const [x, y] of pts) { const [sx, sy] = pt(x, y); g.fillStyle = "#fff"; g.beginPath(); g.arc(sx, sy, 3 * dpr, 0, 7); g.fill(); }
    }
    if (crossA) { const A = centre(crossA); if (A) { const [sx, sy] = pt(A[0], A[1]); g.strokeStyle = "#fff"; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(sx, sy, 8 * dpr, 0, 7); g.stroke(); } }
  }, [paint.rivers, rails, adj, supply, riverPts, chain, crossA, centre]);
  useEffect(() => {
    const r = rendRef.current;
    if (!r) return;
    r.onDraw = drawOverlay;
    r.requestDraw();
  }, [drawOverlay, gen]);

  // ---- edits
  const apply = (label: string, files: Record<string, string | null>) => { if (editable) p.apply(label, files); };
  const pickAt = (cx: number, cy: number) => {
    const r = rendRef.current!;
    const [mx, my] = r.toMap(cx, cy);
    if (my < 0 || my >= meta.height) return { id: 0, mx, my };
    return { id: work[Math.floor(my) * meta.width + Math.floor(mx)], mx, my };
  };
  const setProvinces = (ids: number[], patch: Partial<Province>, label: string) => {
    if (!ids.length) return;
    const set = new Set(ids);
    const next = provs.map((x) => (set.has(x.id) ? { ...x, ...patch } : x));
    apply(label, { [DEFINITION_FILE]: writeDefinition(next) });
  };
  const savePaint = (next: PaintRecord, label: string) => apply(label, { [PAINT_FILE]: JSON.stringify(next) });

  // ---- pointer handling
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const sweep = useRef<Set<number> | null>(null);
  const strokeRef = useRef<ProvinceStroke | null>(null);
  const [sweepN, setSweepN] = useState(0);
  const dirty = useRef<[number, number, number, number] | null>(null);

  const stampTo = (mx: number, my: number) => {
    const s = strokeRef.current;
    if (!s) return;
    const prev = s.pts[s.pts.length - 1];
    s.pts.push([Math.round(mx), Math.round(my)]);
    const part: ProvinceStroke = { ...s, pts: prev ? [prev, s.pts[s.pts.length - 1]] : [s.pts[0]] };
    applyStroke(work, meta.width, meta.height, part);
    const x0 = Math.floor(Math.min(prev?.[0] ?? mx, mx) - s.radius - 1), y0 = Math.floor(Math.min(prev?.[1] ?? my, my) - s.radius - 1);
    const x1 = Math.ceil(Math.max(prev?.[0] ?? mx, mx) + s.radius + 1), y1 = Math.ceil(Math.max(prev?.[1] ?? my, my) + s.radius + 1);
    const dr = dirty.current;
    dirty.current = dr ? [Math.min(dr[0], x0), Math.min(dr[1], y0), Math.max(dr[2], x1), Math.max(dr[3], y1)] : [x0, y0, x1, y1];
    rendRef.current?.patchIds(work, Math.max(0, x0), Math.max(0, y0), x1 - x0 + 1, y1 - y0 + 1);
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const rect = canvasRef.current!.getBoundingClientRect();
    const { id, mx, my } = pickAt(e.clientX - rect.left, e.clientY - rect.top);
    if (e.button !== 0 || !editable && tool !== "inspect") { drag.current = { x: e.clientX, y: e.clientY, moved: false }; return; }
    if (tool === "terrain" || tool === "kind" || tool === "state") { sweep.current = new Set(); addSweep(id); return; }
    if (tool === "shape" && target) {
      strokeRef.current = { id: target, radius: brush, only: takeFrom || undefined, pts: [] };
      stampTo(mx, my);
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const addSweep = (id: number) => {
    const s = sweep.current;
    const pr = provById.get(id);
    if (!s || !pr || s.has(id)) return;
    if (tool === "state" && pr.kind !== "land") return;
    s.add(id);
    setSweepN(s.size);
  };
  const onMove = (e: React.PointerEvent) => {
    const r = rendRef.current;
    if (!r) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const { id, mx, my } = pickAt(e.clientX - rect.left, e.clientY - rect.top);
    if (drag.current) {
      const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
      if (drag.current.moved || Math.abs(dx) + Math.abs(dy) > 4) {
        drag.current.moved = true;
        r.panBy(dx, dy);
        drag.current.x = e.clientX; drag.current.y = e.clientY;
      }
    }
    if (strokeRef.current) stampTo(mx, my);
    if (sweep.current) addSweep(id);
    if (r.hover !== id) { r.hover = id; r.requestDraw(); }
    setHover(id ? { id, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
  };
  const onUp = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const { id, mx, my } = pickAt(e.clientX - rect.left, e.clientY - rect.top);
    if (strokeRef.current) {
      const s = strokeRef.current;
      strokeRef.current = null;
      dirty.current = null;
      savePaint({ ...paint, strokes: [...paint.strokes, s] }, `Reshape province ${s.id}`);
      return;
    }
    if (sweep.current) {
      const ids = [...sweep.current];
      sweep.current = null;
      setSweepN(0);
      if (tool === "terrain") setProvinces(ids.filter((i) => provById.get(i)?.kind === "land"), { terrain }, `Terrain ${terrain} on ${ids.length} provinces`);
      else if (tool === "kind") setProvinces(ids, { kind, ...(kind !== "land" ? { terrain: kind === "sea" ? "ocean" : "lakes" } : { terrain: terrain === "ocean" || terrain === "lakes" ? "plains" : terrain }) }, `Make ${ids.length} provinces ${kind}`);
      else if (tool === "state") {
        const st = meta.states.find((x) => x.id === stateTarget);
        if (st) void ops.moveProvinces(ids, st);
      }
      return;
    }
    if (drag.current && !drag.current.moved) click(id, mx, my);
    drag.current = null;
  };
  const click = (id: number, mx: number, my: number) => {
    if (tool === "inspect") return setSelId(id);
    if (tool === "river") return setRiverPts((a) => [...a, [Math.round(mx), Math.round(my)]]);
    if (!id) return;
    if (tool === "rail") {
      if (railErase) {
        const next = rails.filter((r) => !r.provinces.includes(id));
        if (next.length !== rails.length) apply(`Remove ${rails.length - next.length} railways at ${id}`, { [RAILWAYS_FILE]: writeRailways(next) });
        return;
      }
      return setChain((c) => (c[c.length - 1] === id ? c : [...c, id]));
    }
    if (tool === "resource" || tool === "building" || tool === "vp") {
      const st = d.stateById.get(provById.get(id)?.state ?? 0);
      if (!st) return setNote("Click a land province that belongs to a state.");
      if (tool === "resource") void ops.edit(st, `${resource} ${amount} in ${st.name}`, (t) => se.setResource(t, resource, amount));
      else if (tool === "building") void ops.edit(st, `${building} ${level} in ${st.name}`, (t) => se.setBuilding(t, building, level));
      else void ops.setVictoryPoints(st, id, vpValue);
      return setNote(tool === "resource" ? `${st.name}: ${resource} ${amount}` : tool === "building" ? `${st.name}: ${building} level ${level}` : `Province ${id}: ${vpValue} victory points`);
    }
    if (tool === "supply") {
      const has = supply.find((s) => s.province === id);
      const next: SupplyNode[] = has ? supply.filter((s) => s.province !== id) : [...supply, { level: supplyLevel, province: id }];
      return apply(has ? `Remove supply hub ${id}` : `Supply hub in ${id}`, { [SUPPLY_FILE]: writeSupply(next) });
    }
    if (tool === "cross") {
      if (!crossA) return setCrossA(id);
      if (crossA !== id) {
        const a: Adjacency = { from: crossA, to: id, type: crossKind, through: -1, rule: "", comment: "Kaiserwerk" };
        apply(`Crossing ${crossA} to ${id}`, { [ADJACENCIES_FILE]: writeAdjacencies([...adj, a]) });
      }
      return setCrossA(0);
    }
  };

  const finishRail = () => {
    if (chain.length < 2) return setChain([]);
    apply(`Railway of ${chain.length} provinces`, { [RAILWAYS_FILE]: writeRailways([...rails, { level: railLevel, provinces: chain }]) });
    setChain([]);
  };
  const finishRiver = () => {
    if (riverPts.length < 2) return setRiverPts([]);
    const rv: River = { width: riverW, pts: riverPts };
    savePaint({ ...paint, rivers: [...paint.rivers, rv] }, "Draw river");
    setRiverPts([]);
  };
  const newProvince = () => {
    const used = new Set(provs.map((x) => (x.rgb[0] << 16) | (x.rgb[1] << 8) | x.rgb[2]));
    let rgb: [number, number, number];
    do rgb = [1 + Math.floor(Math.random() * 254), 1 + Math.floor(Math.random() * 254), 1 + Math.floor(Math.random() * 254)];
    while (used.has((rgb[0] << 16) | (rgb[1] << 8) | rgb[2]));
    const id = maxId + 1;
    apply(`New province ${id}`, { [DEFINITION_FILE]: writeDefinition([...provs, { id, rgb, kind, coastal: false, terrain: kind === "land" ? terrain : kind === "sea" ? "ocean" : "lakes", continent: 0, state: 0 }]) });
    setTarget(id);
    setTool("shape");
  };

  // ---- build images
  const empties = useMemo(() => {
    const seen = new Uint8Array(maxId + 1);
    for (let i = 0; i < work.length; i++) seen[work[i]] = 1;
    return provs.filter((x) => !seen[x.id]).map((x) => x.id);
  }, [work, provs, maxId, geoRev]); // eslint-disable-line react-hooks/exhaustive-deps
  const built = (paint as PaintRecord & { built?: number }).built ?? 0;
  const pending = paint.strokes.length + paint.rivers.length;
  const build = async () => {
    setBusy(true);
    setNote("Building images… this takes a few seconds");
    try {
      await new Promise((r) => setTimeout(r, 30));
      const files: Record<string, string> = {};
      if (paint.strokes.length || defText) files[PROVINCES_BMP] = toBase64(writeBmp(provincesBitmap(work, meta.width, meta.height, provs)));
      let rivers = readBmp(await api.gameReadBinary(game, RIVERS_BMP));
      if (rivers.bpp !== 8) throw new Error("The game's rivers.bmp is not an 8-bit image");
      rivers = { ...rivers, data: Uint8Array.from(rivers.data), palette: rivers.palette ?? riverPalette() };
      for (const rv of paint.rivers) drawRiver(rivers, rv);
      if (paint.rivers.length) files[RIVERS_BMP] = toBase64(writeBmp(rivers));
      const rec = { ...paint, built: pending };
      p.apply("Build map images", { ...files, [PAINT_FILE]: JSON.stringify(rec) });
      setNote(`Built ${Object.keys(files).map((f) => f.replace("map/", "")).join(" and ") || "nothing new"}.`);
    } catch (e) {
      setNote(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  const hp = hover ? provById.get(hover.id) : undefined;
  const sel = provById.get(selId);
  const selState = sel ? d.stateById.get(sel.state) : undefined;
  const tl = TOOLS.find((t) => t.id === tool)!;

  return (
    <div className="mapview">
      <div className="mapstage">
        <canvas ref={canvasRef} className={tool === "shape" || tool === "terrain" ? "painting" : ""} onContextMenu={(e) => e.preventDefault()} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => setHover(null)} />
        <canvas ref={overlayRef} style={{ pointerEvents: "none" }} />
        <div className="floating modebar" role="tablist">
          {(["terrain", "provinces", "states", "political", "resources"] as MapMode[]).map((m) => (
            <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>
          ))}
        </div>
        <div className="floating toolbar painter-tools">
          {TOOLS.map((t) => (
            <button key={t.id} className={tool === t.id ? "on" : ""} title={t.hint} onClick={() => { setTool(t.id); setChain([]); setRiverPts([]); setCrossA(0); }}>
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>
        <div className="floating painthint">
          <tl.icon size={14} /> {tl.hint}
          {!editable && tool !== "inspect" && <b> · open or create a mod to edit</b>}
          {sweepN > 0 && <span className="muted">· {sweepN} provinces</span>}
        </div>
        <div className="floating zoombar">
          <button onClick={() => rendRef.current?.zoomAt(canvasRef.current!.clientWidth / 2, canvasRef.current!.clientHeight / 2, 1.4)}><Plus size={16} /></button>
          <button onClick={() => rendRef.current?.zoomAt(canvasRef.current!.clientWidth / 2, canvasRef.current!.clientHeight / 2, 1 / 1.4)}><Minus size={16} /></button>
        </div>
        {hover && hp && (
          <div className="floating hovertip" style={{ left: hover.x + 16, top: hover.y + 14 }}>
            <b>Province {hp.id}</b> <span className="muted">{hp.kind} · {hp.terrain}</span>
          </div>
        )}
      </div>

      <aside className="inspector painter-panel">
        <h2>{tl.label}</h2>
        <div className="sub">{tl.hint}</div>

        {tool === "terrain" && (
          <section>
            <div className="eyebrow">Terrain</div>
            <div className="terrainchips">
              {terrains.filter((t) => t !== "ocean" && t !== "lakes" && t !== "unknown").map((t) => (
                <button key={t} className={`pill selectable ${terrain === t ? "on" : ""}`} onClick={() => setTerrain(t)}>
                  <span className="swatch" style={{ background: `rgb(${(TERRAIN_COLORS[t] ?? TERRAIN_COLORS.unknown).join(",")})` }} /> {t.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </section>
        )}
        {tool === "kind" && (
          <section>
            <div className="eyebrow">Make it</div>
            <div className="pillrow">{KINDS.map((k) => <button key={k} className={`pill selectable ${kind === k ? "on" : ""}`} onClick={() => setKind(k)}>{k}</button>)}</div>
          </section>
        )}
        {tool === "shape" && (
          <section>
            <div className="eyebrow">Province to paint</div>
            <div className="row">
              <input className="input" type="number" min={1} max={maxId} value={target || ""} placeholder="id" onChange={(e) => setTarget(Number(e.target.value) || 0)} />
              <button className="btn sm" onClick={() => selId && setTarget(selId)} disabled={!selId}>Use selected ({selId || "none"})</button>
            </div>
            <button className="btn sm" style={{ marginTop: 6 }} disabled={!editable} onClick={newProvince}><Plus size={13} /> New province</button>
            <div className="eyebrow">Brush size {brush}px</div>
            <input type="range" min={1} max={40} value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
            <div className="eyebrow">Only take pixels from province</div>
            <input className="input" type="number" min={0} value={takeFrom || ""} placeholder="any" onChange={(e) => setTakeFrom(Number(e.target.value) || 0)} />
            <p className="muted" style={{ fontSize: 12 }}>Tip: zoom in close, drag along a border. Pick a sea province as target to cut land away.</p>
            {strokeRef.current === null && paint.strokes.length > 0 && (
              <button className="btn sm ghost" onClick={() => savePaint({ ...paint, strokes: paint.strokes.slice(0, -1) }, "Undo brush stroke")}><Undo2 size={13} /> Remove last stroke ({paint.strokes.length})</button>
            )}
          </section>
        )}
        {tool === "river" && (
          <section>
            <div className="eyebrow">Width</div>
            <div className="pillrow">{RIVER_WIDTHS.map(([w, l]) => <button key={w} className={`pill selectable ${riverW === w ? "on" : ""}`} onClick={() => setRiverW(w)}>{l}</button>)}</div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn primary sm" disabled={riverPts.length < 2} onClick={finishRiver}><Check size={13} /> Finish river</button>
              <button className="btn sm ghost" onClick={() => setRiverPts([])}>Cancel</button>
            </div>
            <div className="muted" style={{ fontSize: 12 }}>{paint.rivers.length} rivers drawn by you.</div>
            {paint.rivers.length > 0 && <button className="btn sm ghost" onClick={() => savePaint({ ...paint, rivers: paint.rivers.slice(0, -1) }, "Remove last river")}><Undo2 size={13} /> Remove last river</button>}
          </section>
        )}
        {tool === "rail" && (
          <section>
            <label className="check"><input type="checkbox" checked={railErase} onChange={(e) => { setRailErase(e.target.checked); setChain([]); }} /> <Eraser size={13} /> Erase: click a province to remove railways through it</label>
            {!railErase && (
              <>
                <div className="eyebrow">Level</div>
                <div className="pillrow">{[1, 2, 3, 4, 5].map((l) => <button key={l} className={`pill selectable ${railLevel === l ? "on" : ""}`} onClick={() => setRailLevel(l)}>{l}</button>)}</div>
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn primary sm" disabled={chain.length < 2} onClick={finishRail}><Check size={13} /> Finish ({chain.length})</button>
                  <button className="btn sm ghost" onClick={() => setChain([])}>Cancel</button>
                </div>
              </>
            )}
            <div className="eyebrow">Your railways ({myRails.length})</div>
            <div className="paintlist">{myRails.map((r, i) => (
              <div key={i} className="row between"><span className="mono">L{r.level}: {r.provinces[0]} → {r.provinces[r.provinces.length - 1]}</span>
                <button className="iconbtn" onClick={() => apply("Remove railway", { [RAILWAYS_FILE]: writeRailways(rails.filter((x) => x !== r)) })}><Trash2 size={13} /></button></div>
            ))}</div>
          </section>
        )}
        {tool === "supply" && (
          <section>
            <div className="eyebrow">Hub level</div>
            <div className="pillrow">{[1, 2].map((l) => <button key={l} className={`pill selectable ${supplyLevel === l ? "on" : ""}`} onClick={() => setSupplyLevel(l)}>{l}</button>)}</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{supply.length} hubs on the map. Click a gold diamond's province to remove it.</div>
          </section>
        )}
        {tool === "cross" && (
          <section>
            <div className="pillrow">{(["sea", "land"] as const).map((k) => <button key={k} className={`pill selectable ${crossKind === k ? "on" : ""}`} onClick={() => setCrossKind(k)}>{k === "sea" ? "Sea crossing" : "Land crossing"}</button>)}</div>
            <div className="muted" style={{ fontSize: 12 }}>{crossA ? `From province ${crossA}: now click the other end.` : "Click the first province."}</div>
            <div className="eyebrow">Your crossings ({myAdj.length})</div>
            <div className="paintlist">{myAdj.map((a, i) => (
              <div key={i} className="row between"><span className="mono">{a.from} ↔ {a.to} ({a.type})</span>
                <button className="iconbtn" onClick={() => apply("Remove crossing", { [ADJACENCIES_FILE]: writeAdjacencies(adj.filter((x) => x !== a)) })}><Trash2 size={13} /></button></div>
            ))}</div>
          </section>
        )}
        {tool === "resource" && (
          <section>
            <div className="pillrow">{RESOURCES.map((r) => <button key={r} className={`pill selectable ${resource === r ? "on" : ""}`} onClick={() => { setResource(r); setMode("resources"); }}>{r}</button>)}</div>
            <div className="eyebrow">Amount: {amount}</div>
            <input type="range" min={0} max={200} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
            <p className="muted" style={{ fontSize: 12 }}>0 removes it. The map switches to the resources view so you can see the result.</p>
          </section>
        )}
        {tool === "building" && (
          <section>
            <select className="input" value={building} onChange={(e) => setBuilding(e.target.value)}>{STATE_BUILDINGS.map((b) => <option key={b} value={b}>{b.replace(/_/g, " ")}</option>)}</select>
            <div className="eyebrow">Level: {level}</div>
            <input type="range" min={0} max={10} value={level} onChange={(e) => setLevel2(Number(e.target.value))} />
          </section>
        )}
        {tool === "vp" && (
          <section>
            <div className="eyebrow">Victory points: {vpValue}</div>
            <input type="range" min={0} max={50} value={vpValue} onChange={(e) => setVpValue(Number(e.target.value))} />
            <p className="muted" style={{ fontSize: 12 }}>0 removes them from the province.</p>
          </section>
        )}
        {tool === "state" && (
          <section>
            <div className="eyebrow">Move provinces into</div>
            <select className="input" value={stateTarget || ""} onChange={(e) => setStateTarget(Number(e.target.value) || 0)}>
              <option value="">Pick a state…</option>
              {meta.states.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}
            </select>
            {!stateTarget && <p className="muted" style={{ fontSize: 12 }}>Choose a state, then drag over provinces. Victory points and buildings move with them.</p>}
          </section>
        )}

        {tool === "inspect" && (
          <section>
            {sel ? (
              <>
                <div className="field"><label>Province</label><div className="val"><b>{sel.id}</b> <span className="swatch" style={{ background: `rgb(${sel.rgb.join(",")})` }} /> <span className="muted mono">{sel.rgb.join(", ")}</span></div></div>
                <div className="field"><label>Type</label><div className="val">{sel.kind}{sel.coastal ? " · coastal" : ""}</div></div>
                <div className="field"><label>Terrain</label><div className="val">{sel.terrain}</div></div>
                <div className="field"><label>State</label><div className="val">{selState ? `${selState.id} ${selState.name}` : "none"}</div></div>
                <div className="field"><label>Pixels</label><div className="val">{fmt(geo.n[sel.id] ?? 0)}</div></div>
                <label className="check"><input type="checkbox" checked={sel.coastal} disabled={!editable} onChange={(e) => setProvinces([sel.id], { coastal: e.target.checked }, `Coastal ${sel.id}`)} /> Coastal</label>
              </>
            ) : <p className="muted">Click a province.</p>}
          </section>
        )}

        <section>
          <div className="eyebrow">Images</div>
          <p className="muted" style={{ fontSize: 12 }}>
            Terrain, types, railways, supply hubs and crossings are saved as the game's own text files at once. Brush strokes and rivers become <span className="mono">provinces.bmp</span> and <span className="mono">rivers.bmp</span> when you build.
          </p>
          <button className="btn primary sm" disabled={!editable || busy || !pending} onClick={() => void build()}><Hammer size={13} /> Build map images</button>
          {pending > 0 && built !== pending && <div className="warn" style={{ fontSize: 12, marginTop: 6 }}>{pending - Math.min(built, pending)} change(s) not built into the images yet.</div>}
          {empties.length > 0 && <div className="bad" style={{ fontSize: 12, marginTop: 6 }}>Provinces with no pixels (the game rejects these): {empties.slice(0, 12).join(", ")}{empties.length > 12 ? "…" : ""}</div>}
          {note && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{note}</div>}
        </section>
      </aside>
      <datalist id="kw-tags">{meta.countries.map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
    </div>
  );
}
