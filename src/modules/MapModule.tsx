import { Lasso, Lock, Merge, Minus, MousePointer2, Paintbrush, Plus, Scan, Search, Split } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CountryInfo, MapMeta, Province, StateInfo } from "../../shared/types";
import { buildColors, buildInfo, derive, MODES, RAMP_CSS, TERRAIN_COLORS, provinceGeometry, type MapMode } from "../map/modes";
import { MapRenderer } from "../map/renderer";
import { countryLabels, drawLabels, stateLabels } from "../map/labels";
import { useApp, type MapData } from "../lib/store";
import { useProject } from "../lib/project";
import { useWorld } from "../lib/world";
import { useStateOps } from "../lib/stateOps";
import { ProvinceEdit, StateEditor } from "./StateEditor";
import { CountryEditor } from "./CountryEditor";

export type PickLevel = "province" | "state" | "country";
type Selection = { kind: "province"; id: number } | { kind: "state"; id: number } | { kind: "country"; tag: string } | null;

const fmt = (n: number) => n.toLocaleString("en-US");
const rgbCss = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const pretty = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function MapModule({ initialMode, level: initialLevel }: { initialMode: MapMode; level: PickLevel }) {
  const { map, mapLoading, mapError, loadMap, settings } = useApp();
  const world = useWorld();
  useEffect(() => {
    if (settings.gamePath) loadMap();
  }, [settings.gamePath, loadMap]);

  if (!settings.gamePath)
    return (
      <div className="empty">
        <div className="inner">
          <h2>No game selected</h2>
          <p>Pick your Hearts of Iron IV install under Game &amp; DLCs to load the map.</p>
        </div>
      </div>
    );
  if (mapError) return <div className="empty"><div className="inner"><h2>Could not load the map</h2><p className="mono">{mapError}</p></div></div>;
  if (!map || !world || mapLoading)
    return (
      <div className="empty">
        <div className="inner">
          <div className="spinner" />
          <h2>Reading your map</h2>
          <p>provinces.bmp, definition.csv and every state file, straight from your install.</p>
        </div>
      </div>
    );
  return <MapView data={map} meta={world} initialMode={initialMode} initialLevel={initialLevel} />;
}

function MapView({ data, meta, initialMode, initialLevel }: { data: MapData; meta: MapMeta; initialMode: MapMode; initialLevel: PickLevel }) {
  const { ids } = data;
  const project = useProject();
  const editable = !!project.mod;
  const ops = useStateOps(meta);
  const [gen, setGen] = useState(0);
  const [paintTo, setPaintTo] = useState<number | null>(null);
  const [stroke, setStroke] = useState<number[]>([]);
  const metaRef = useRef(meta);
  metaRef.current = meta;
  useEffect(() => {
    if (!editable) setPaintTo(null);
  }, [editable]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLCanvasElement>(null);
  const rendRef = useRef<MapRenderer | null>(null);
  const [mode, setMode] = useState<MapMode>(initialMode);
  const [level, setLevel] = useState<PickLevel>(initialLevel);
  const [sel, setSel] = useState<Selection>(null);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [paintHint, setPaintHint] = useState(false);
  useEffect(() => {
    if (paintTo) setPaintHint(false);
  }, [paintTo]);

  const d = useMemo(() => derive(meta), [meta]);
  const provById = useMemo(() => new Map(meta.provinces.map((p) => [p.id, p])), [meta]);
  const countryByTag = useMemo(() => new Map(meta.countries.map((c) => [c.tag, c])), [meta]);
  const geo = useMemo(() => provinceGeometry(ids, meta.width, meta.height, d.maxId), [ids, meta, d.maxId]);

  const cLabels = useMemo(() => countryLabels(meta, geo), [meta, geo]);
  const sLabels = useMemo(() => stateLabels(meta, geo), [meta, geo]);

  useEffect(() => setMode(initialMode), [initialMode]);
  useEffect(() => setLevel(initialLevel), [initialLevel]);

  // Create the renderer once per map image; state data changes only refresh its lookup textures.
  const maxId = d.maxId;
  useEffect(() => {
    const meta = metaRef.current;
    const canvas = canvasRef.current!;
    let r: MapRenderer;
    try {
      r = new MapRenderer(canvas, ids, meta.width, meta.height, maxId);
    } catch (e) {
      setErr(String(e));
      return;
    }
    rendRef.current = r;
    r.resize();
    setGen((g) => g + 1);
    // Start over Europe, like the game.
    const fit = canvas.height / meta.height;
    r.centerOn(meta.width * 0.53, meta.height * 0.27, Math.max(fit * 2.2, 0.6));
    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      r.dispose();
      rendRef.current = null;
    };
  }, [ids, maxId]);

  useEffect(() => {
    const r = rendRef.current;
    if (!r) return;
    r.setInfo(buildInfo(meta, d, r.lutSize));
    r.requestDraw();
  }, [meta, d, gen]);

  // Label overlay, redrawn after every map draw.
  useEffect(() => {
    const r = rendRef.current;
    const lc = labelRef.current;
    if (!r || !lc) return;
    const ctx = lc.getContext("2d")!;
    const kind = mode === "political" ? "country" : mode === "states" || mode === "population" || mode === "resources" ? "state" : null;
    r.onDraw = () => {
      const c = canvasRef.current!;
      if (lc.width !== c.width || lc.height !== c.height) {
        lc.width = c.width;
        lc.height = c.height;
      }
      if (!kind) ctx.clearRect(0, 0, lc.width, lc.height);
      else drawLabels(ctx, r, kind === "country" ? cLabels : sLabels, kind);
    };
    r.requestDraw();
    return () => {
      r.onDraw = null;
    };
  }, [mode, cLabels, sLabels, gen]);

  useEffect(() => {
    const r = rendRef.current;
    if (!r) return;
    r.mode = mode === "political" ? 0 : 1;
    r.setColors(buildColors(meta, d, mode, r.lutSize));
  }, [mode, meta, d, gen]);

  useEffect(() => {
    const r = rendRef.current;
    if (!r) return;
    r.selProv = sel?.kind === "province" ? sel.id : 0;
    r.selState = paintTo ?? (sel?.kind === "state" ? sel.id : 0);
    r.selOwner = sel?.kind === "country" ? d.ownerIndex.get(sel.tag) ?? 0 : 0;
    r.requestDraw();
  }, [sel, d, gen, paintTo]);

  const pickAt = (cx: number, cy: number) => {
    const r = rendRef.current!;
    const [mx, my] = r.toMap(cx, cy);
    if (my < 0 || my >= meta.height) return 0;
    return ids[Math.floor(my) * meta.width + Math.floor(mx)];
  };

  const select = (pid: number) => {
    const p = provById.get(pid);
    if (!p) return setSel(null);
    if (level === "province" || p.kind !== "land") return setSel({ kind: "province", id: pid });
    const s = d.stateById.get(p.state);
    if (level === "state" && s) return setSel({ kind: "state", id: s.id });
    if (level === "country" && s?.owner) return setSel({ kind: "country", tag: s.owner });
    setSel({ kind: "province", id: pid });
  };

  const focusProvinces = (pids: number[], zoom?: number) => {
    let x = 0, y = 0, n = 0;
    for (const id of pids) {
      x += geo.sx[id];
      y += geo.sy[id];
      n += geo.n[id];
    }
    if (n) rendRef.current?.centerOn(x / n, y / n, zoom ?? Math.max(rendRef.current.view.zoom, 2));
  };

  // Pointer handling: drag to pan, click to select, wheel to zoom.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const strokeRef = useRef<Set<number> | null>(null);
  const addToStroke = (pid: number) => {
    const set = strokeRef.current;
    const p = provById.get(pid);
    if (!set || !p || p.kind !== "land" || !p.state || p.state === paintTo || set.has(pid)) return;
    set.add(pid);
    setStroke([...set]);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    if (paintTo && e.button === 0) {
      strokeRef.current = new Set();
      const rect = canvasRef.current!.getBoundingClientRect();
      addToStroke(pickAt(e.clientX - rect.left, e.clientY - rect.top));
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const r = rendRef.current;
    if (!r) return;
    if (drag.current) {
      const dx = e.clientX - drag.current.x;
      const dy = e.clientY - drag.current.y;
      if (drag.current.moved || Math.abs(dx) + Math.abs(dy) > 4) {
        drag.current.moved = true;
        canvasRef.current!.classList.add("dragging");
        r.panBy(dx, dy);
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
      }
    }
    const id = pickAt(e.clientX - rect.left, e.clientY - rect.top);
    if (strokeRef.current) addToStroke(id);
    if (r.hover !== id) {
      r.hover = id;
      r.requestDraw();
    }
    setHover(id ? { id, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    if (strokeRef.current) {
      const pids = [...strokeRef.current];
      strokeRef.current = null;
      setStroke([]);
      const target = paintTo ? meta.states.find((s) => s.id === paintTo) : undefined;
      if (target && pids.length) void ops.moveProvinces(pids, target);
      return;
    }
    if (drag.current && !drag.current.moved) select(pickAt(e.clientX - rect.left, e.clientY - rect.top));
    drag.current = null;
    canvasRef.current!.classList.remove("dragging");
  };
  useEffect(() => {
    const c = canvasRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = c.getBoundingClientRect();
      rendRef.current?.zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0015));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBtn = (f: number) => {
    const c = canvasRef.current!;
    rendRef.current?.zoomAt(c.clientWidth / 2, c.clientHeight / 2, f);
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: { label: string; sub: string; color?: [number, number, number]; go: () => void }[] = [];
    for (const c of meta.countries) {
      if (c.tag.toLowerCase() === q || c.name.toLowerCase().includes(q))
        out.push({
          label: c.name,
          sub: c.tag,
          color: c.color,
          go: () => {
            setLevel("country");
            setSel({ kind: "country", tag: c.tag });
            // Centre on the homeland, the same anchor the map label uses.
            const anchor = cLabels.find((l) => l.tag === c.tag);
            if (anchor) rendRef.current?.centerOn(anchor.x, anchor.y, Math.max(rendRef.current.view.zoom, 1.2));
          },
        });
    }
    for (const s of meta.states) {
      if (String(s.id) === q || s.name.toLowerCase().includes(q))
        out.push({ label: s.name, sub: `State ${s.id}`, go: () => { setLevel("state"); setSel({ kind: "state", id: s.id }); focusProvinces(s.provinces, 3); } });
    }
    if (/^\d+$/.test(q) && provById.has(Number(q)))
      out.push({ label: `Province ${q}`, sub: provById.get(Number(q))!.terrain, go: () => { setLevel("province"); setSel({ kind: "province", id: Number(q) }); focusProvinces([Number(q)], 6); } });
    // An exact tag or id match goes first.
    const exact = (r: (typeof out)[number]) => r.sub.toLowerCase() === q || r.sub.toLowerCase() === `state ${q}`;
    return [...out.filter(exact), ...out.filter((r) => !exact(r))].slice(0, 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, meta, provById, cLabels]);

  const hp = hover ? provById.get(hover.id) : undefined;
  const hs = hp ? d.stateById.get(hp.state) : undefined;

  return (
    <div className="mapview">
      <div className="mapstage">
        <canvas ref={canvasRef} className={paintTo ? "painting" : ""} onContextMenu={(e) => e.preventDefault()} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={() => setHover(null)} />
        <canvas ref={labelRef} style={{ pointerEvents: "none" }} />
        {err && <div className="empty"><div className="inner"><h2>Map renderer unavailable</h2><p>{err}</p></div></div>}

        <div className="floating modebar" role="tablist" aria-label="Map mode">
          {MODES.map((m) => (
            <button key={m.id} className={mode === m.id ? "on" : ""} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>

        <div className="floating searchbox">
          <Search size={14} />
          <input placeholder="Find state, country or province…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {results.length > 0 && (
            <div className="results">
              {results.map((r, i) => (
                <button key={i} onClick={() => { r.go(); setQuery(""); }}>
                  {r.color && <span className="swatch" style={{ background: rgbCss(r.color) }} />}
                  <span style={{ flex: 1 }}>{r.label}</span>
                  <span className="muted mono" style={{ fontSize: 11 }}>{r.sub}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <Legend mode={mode} />

        <div className="floating toolbar">
          <button className={level === "province" ? "on" : ""} onClick={() => setLevel("province")} title="Click selects a province">
            <MousePointer2 size={14} /> Province
          </button>
          <button className={level === "state" ? "on" : ""} onClick={() => setLevel("state")} title="Click selects a state">
            <Scan size={14} /> State
          </button>
          <button className={level === "country" ? "on" : ""} onClick={() => setLevel("country")} title="Click selects a country">
            <Scan size={14} /> Country
          </button>
          <span style={{ width: 1, background: "var(--kw-line-strong)", margin: "4px 4px" }} />
          <button
            className={paintTo ? "on" : ""}
            disabled={!editable}
            title={!editable ? "Open or create a mod to edit the map" : paintTo ? "Stop painting" : "Paint provinces into the selected state (right-drag pans)"}
            onClick={() => {
              if (paintTo) return setPaintTo(null);
              const target = sel?.kind === "state" ? sel.id : sel?.kind === "province" ? provById.get(sel.id)?.state : undefined;
              if (target) setPaintTo(target);
              else setPaintHint(true);
            }}
          >
            <Paintbrush size={14} /> Paint
          </button>
          {[
            [Lasso, "Lasso"],
            [Split, "Split"],
            [Merge, "Merge"],
          ].map(([Icon, label]) => {
            const I = Icon as typeof Paintbrush;
            return (
              <button key={label as string} disabled title={label === "Split" ? "Select a province and use New state in the inspector" : "Coming soon"}>
                <I size={14} /> {label as string}
              </button>
            );
          })}
        </div>

        {(paintTo || paintHint) && (
          <div className="floating painthint">
            {paintTo ? (
              <>
                <Paintbrush size={14} /> Painting into <b>{d.stateById.get(paintTo)?.name ?? paintTo}</b>
                {stroke.length > 0 && <span className="muted">· {stroke.length} provinces</span>}
                <span className="muted">· drag over provinces, right-drag to pan</span>
                <button className="btn sm ghost" onClick={() => setPaintTo(null)}>Done</button>
              </>
            ) : (
              <>
                Select a state first, then press Paint.
                <button className="btn sm ghost" onClick={() => setPaintHint(false)}>OK</button>
              </>
            )}
          </div>
        )}

        <div className="floating zoombar">
          <button onClick={() => zoomBtn(1.4)} aria-label="Zoom in"><Plus size={16} /></button>
          <button onClick={() => zoomBtn(1 / 1.4)} aria-label="Zoom out"><Minus size={16} /></button>
        </div>

        {hover && hp && (
          <div className="floating hovertip" style={{ left: hover.x + 16, top: hover.y + 14 }}>
            {hs ? (
              <>
                <b>{hs.name}</b> <span className="muted">· {hs.owner ? countryByTag.get(hs.owner)?.name ?? hs.owner : "unowned"}</span>
                <div className="muted mono" style={{ fontSize: 11 }}>
                  province {hp.id} · {hp.terrain} · state {hs.id}
                </div>
              </>
            ) : (
              <>
                <b>{hp.kind === "lake" ? "Lake" : "Sea"}</b> <span className="muted mono">province {hp.id}</span>
              </>
            )}
          </div>
        )}
      </div>
      <datalist id="kw-tags">
        {meta.countries.map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}
      </datalist>
      <datalist id="kw-states-all">
        {meta.states.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
      </datalist>
      <Inspector
        sel={sel}
        meta={meta}
        provById={provById}
        stateById={d.stateById}
        countryByTag={countryByTag}
        regionOfProv={d.regionOfProv}
        edit={editable ? { ops, paintTo, setPaintTo } : null}
        onSelect={(s, focus) => {
          setSel(s);
          if (!focus) return;
          if (s?.kind === "state") focusProvinces(d.stateById.get(s.id)?.provinces ?? [], 3);
          if (s?.kind === "province") focusProvinces([s.id], 6);
        }}
      />
    </div>
  );
}

function Legend({ mode }: { mode: MapMode }) {
  if (mode === "population" || mode === "resources")
    return (
      <div className="floating legend">
        <div>{mode === "population" ? "State population (manpower)" : "Total state resources"}</div>
        <div className="ramp" style={{ background: RAMP_CSS }} />
        <div style={{ display: "flex", justifyContent: "space-between" }} className="muted">
          <span>low</span>
          <span>{mode === "population" ? "log scale" : ""}</span>
          <span>high</span>
        </div>
      </div>
    );
  if (mode === "terrain")
    return (
      <div className="floating legend" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 12 }}>
        {Object.entries(TERRAIN_COLORS)
          .filter(([k]) => k !== "unknown")
          .map(([k, c]) => (
            <div className="row" key={k}>
              <span className="swatch" style={{ background: rgbCss(c) }} />
              {pretty(k)}
            </div>
          ))}
      </div>
    );
  return null;
}

interface InspectorProps {
  sel: Selection;
  meta: MapMeta;
  provById: Map<number, Province>;
  stateById: Map<number, StateInfo>;
  countryByTag: Map<string, CountryInfo>;
  regionOfProv: Map<number, number>;
  edit: { ops: ReturnType<typeof useStateOps>; paintTo: number | null; setPaintTo: (id: number | null) => void } | null;
  onSelect: (s: Selection, focus?: boolean) => void;
}

function CountryTag({ tag, countryByTag, onSelect }: { tag: string; countryByTag: Map<string, CountryInfo>; onSelect: InspectorProps["onSelect"] }) {
  const c = countryByTag.get(tag);
  return (
    <button className="tag" onClick={() => onSelect({ kind: "country", tag })} title={c?.name}>
      <span className="swatch" style={{ background: c ? rgbCss(c.color) : "#666" }} />
      {c?.name ?? tag} <span className="muted mono">{tag}</span>
    </button>
  );
}

function Inspector(props: InspectorProps) {
  const { sel, meta, provById, stateById, countryByTag, regionOfProv, onSelect, edit } = props;
  const ro = (
    <div className="readonly-note">
      <Lock size={13} />
      <span>Showing your game's own files, read only. Editing writes to your mod in Documents, never to the game folder.</span>
    </div>
  );

  if (!sel) {
    const land = meta.provinces.filter((p) => p.kind === "land").length;
    return (
      <aside className="inspector">
        <div className="eyebrow">World</div>
        <h2>The map</h2>
        <div className="sub">Exactly as your game loads it.</div>
        <div className="grid2">
          <div className="stat"><div className="k">Provinces</div><div className="v">{fmt(meta.provinces.length)}</div></div>
          <div className="stat"><div className="k">Land provinces</div><div className="v">{fmt(land)}</div></div>
          <div className="stat"><div className="k">States</div><div className="v">{fmt(meta.states.length)}</div></div>
          <div className="stat"><div className="k">Countries</div><div className="v">{fmt(meta.countries.length)}</div></div>
          <div className="stat"><div className="k">Strategic regions</div><div className="v">{fmt(meta.strategicRegions.length)}</div></div>
          <div className="stat"><div className="k">Map size</div><div className="v">{meta.width}×{meta.height}</div></div>
        </div>
        <section className="muted">Click the map to inspect a province, state or country. Drag to pan, scroll to zoom, and use the search box to jump anywhere.</section>
        {ro}
      </aside>
    );
  }

  if (sel.kind === "province") {
    const p = provById.get(sel.id);
    if (!p) return <aside className="inspector" />;
    const s = stateById.get(p.state);
    const region = meta.strategicRegions.find((r) => r.id === regionOfProv.get(p.id));
    const vp = s?.victoryPoints.find(([pid]) => pid === p.id)?.[1];
    return (
      <aside className="inspector">
        <div className="eyebrow">Province</div>
        <h2>Province {p.id}</h2>
        <div className="sub">{pretty(p.kind)}{p.coastal ? " · coastal" : ""}</div>
        <div className="field"><label>Terrain</label><div className="val">{pretty(p.terrain)}</div></div>
        <div className="field"><label>State</label><div className="val">{s ? <button className="tag" onClick={() => onSelect({ kind: "state", id: s.id })}>{s.name} <span className="muted mono">{s.id}</span></button> : "—"}</div></div>
        {s?.owner && <div className="field"><label>Owner</label><div className="val"><CountryTag tag={s.owner} countryByTag={countryByTag} onSelect={onSelect} /></div></div>}
        <div className="field"><label>Victory points</label><div className="val">{vp ?? "—"}</div></div>
        <div className="field"><label>Strategic region</label><div className="val">{region ? `${region.id}` : "—"}</div></div>
        <div className="field"><label>Continent</label><div className="val">{meta.continents[p.continent - 1] ? pretty(meta.continents[p.continent - 1]) : "—"}</div></div>
        <div className="field"><label>Map colour</label><div className="val mono"><span className="swatch" style={{ background: rgbCss(p.rgb) }} />{p.rgb.join(" ")}</div></div>
        {s?.provinceBuildings[String(p.id)] && (
          <div className="field"><label>Buildings</label><div className="val">{Object.entries(s.provinceBuildings[String(p.id)]).map(([k, v]) => `${pretty(k)} ${v}`).join(" · ")}</div></div>
        )}
        {edit && p.kind === "land" && <ProvinceEdit pid={p.id} s={s} ops={edit.ops} onNewState={(id) => onSelect({ kind: "state", id })} />}
        {!edit && ro}
      </aside>
    );
  }

  if (sel.kind === "state") {
    const s = stateById.get(sel.id);
    if (!s) return <aside className="inspector" />;
    if (edit)
      return (
        <aside className="inspector">
          <StateEditor
            s={s}
            ops={edit.ops}
            countryByTag={countryByTag}
            onSelectProvince={(pid) => onSelect({ kind: "province", id: pid }, true)}
            painting={edit.paintTo === s.id}
            onPaint={() => edit.setPaintTo(edit.paintTo === s.id ? null : s.id)}
          />
        </aside>
      );
    const b = s.buildings;
    return (
      <aside className="inspector">
        <div className="eyebrow">State</div>
        <h2>{s.name}</h2>
        <div className="sub mono">STATE {s.id} · {s.provinces.length} provinces</div>
        <div className="field"><label>Owner</label><div className="val">{s.owner ? <CountryTag tag={s.owner} countryByTag={countryByTag} onSelect={onSelect} /> : "—"}</div></div>
        {s.controller && <div className="field"><label>Controller</label><div className="val"><CountryTag tag={s.controller} countryByTag={countryByTag} onSelect={onSelect} /></div></div>}
        <div className="field"><label>Core of</label><div className="val">{s.cores.length ? s.cores.map((t) => <CountryTag key={t} tag={t} countryByTag={countryByTag} onSelect={onSelect} />) : "—"}</div></div>
        {s.claims.length > 0 && <div className="field"><label>Claimed by</label><div className="val">{s.claims.map((t) => <CountryTag key={t} tag={t} countryByTag={countryByTag} onSelect={onSelect} />)}</div></div>}
        <div className="field"><label>Population</label><div className="val mono">{fmt(s.manpower)}</div></div>
        <div className="field"><label>Category</label><div className="val">{s.category ? pretty(s.category) : "—"}</div></div>
        <div className="field"><label>Factories</label><div className="val">{b.industrial_complex ?? 0} civ · {b.arms_factory ?? 0} mil · {b.dockyard ?? 0} dock</div></div>
        <div className="field"><label>Infrastructure</label><div className="val">{b.infrastructure ?? 0}</div></div>
        <div className="field"><label>Resources</label><div className="val">{Object.keys(s.resources).length ? Object.entries(s.resources).map(([k, v]) => `${pretty(k)} ${v}`).join(" · ") : "—"}</div></div>
        {Object.keys(b).filter((k) => !["industrial_complex", "arms_factory", "dockyard", "infrastructure"].includes(k)).length > 0 && (
          <div className="field"><label>Other buildings</label><div className="val">{Object.entries(b).filter(([k]) => !["industrial_complex", "arms_factory", "dockyard", "infrastructure"].includes(k)).map(([k, v]) => `${pretty(k)} ${v}`).join(" · ")}</div></div>
        )}
        <section>
          <div className="eyebrow">Victory points</div>
          <div className="provlist">
            {s.victoryPoints.length ? s.victoryPoints.map(([pid, v]) => <button key={pid} onClick={() => onSelect({ kind: "province", id: pid }, true)}>{pid}: {v}</button>) : <span className="muted">None</span>}
          </div>
        </section>
        <section>
          <div className="eyebrow">Provinces</div>
          <div className="provlist">
            {s.provinces.map((pid) => <button key={pid} onClick={() => onSelect({ kind: "province", id: pid }, true)}>{pid}</button>)}
          </div>
        </section>
        <section className="muted mono" style={{ fontSize: 11 }}>{s.file}</section>
        {ro}
      </aside>
    );
  }

  const c = countryByTag.get(sel.tag);
  if (edit && c)
    return (
      <aside className="inspector">
        <CountryEditor c={c} states={meta.states} onSelectState={(id) => onSelect({ kind: "state", id }, true)} />
      </aside>
    );
  const owned = meta.states.filter((s) => s.owner === sel.tag);
  const cored = meta.states.filter((s) => s.cores.includes(sel.tag));
  const pop = owned.reduce((a, s) => a + s.manpower, 0);
  const civ = owned.reduce((a, s) => a + (s.buildings.industrial_complex ?? 0), 0);
  const mil = owned.reduce((a, s) => a + (s.buildings.arms_factory ?? 0), 0);
  return (
    <aside className="inspector">
      <div className="eyebrow">Country</div>
      <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="swatch" style={{ width: 22, height: 16, background: c ? rgbCss(c.color) : "#666" }} />
        {c?.name ?? sel.tag}
      </h2>
      <div className="sub mono">{sel.tag}</div>
      <div className="grid2">
        <div className="stat"><div className="k">States owned</div><div className="v">{owned.length}</div></div>
        <div className="stat"><div className="k">Cores</div><div className="v">{cored.length}</div></div>
        <div className="stat"><div className="k">Population</div><div className="v">{fmt(pop)}</div></div>
        <div className="stat"><div className="k">Factories</div><div className="v">{civ} civ · {mil} mil</div></div>
      </div>
      <section>
        <div className="eyebrow">Owned states</div>
        <div className="provlist">
          {owned.map((s) => <button key={s.id} onClick={() => onSelect({ kind: "state", id: s.id }, true)}>{s.name}</button>)}
        </div>
      </section>
      {c?.file && <section className="muted mono" style={{ fontSize: 11 }}>{c.file}</section>}
      {ro}
    </aside>
  );
}
