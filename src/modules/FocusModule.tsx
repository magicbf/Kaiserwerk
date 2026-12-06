// Focus tree editor: the tree laid out like the game's, drag to move, edit everything in the side panel.
import { FilePlus2, GitBranchPlus, Image as ImageIcon, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as fx from "../../shared/focus";
import { parseLocLines, locToText } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import { api } from "../lib/api";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";
import { FOCUS_ICON, IconPicker, type PickResult } from "../components/IconPicker";
import { ScriptBuilder } from "../components/ScriptBuilder";
import { CommitInput } from "./StateEditor";

const DIR = "common/national_focus/";
const GX = 96; // game layout: one x step
const GY = 130; // one y step
const LOC_FILE = "localisation/english/replace/kaiserwerk_focus_l_english.yml";

export function ScriptBox({ value, onCommit, placeholder, readOnly }: { value: string; onCommit: (v: string) => void; placeholder?: string; readOnly?: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <textarea
      className="input script"
      spellCheck={false}
      readOnly={readOnly}
      rows={Math.min(14, Math.max(3, v.split("\n").length + 1))}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v)}
    />
  );
}

export function FocusList({ label, ids, all, onChange, readOnly }: { label: string; ids: string[]; all: string[]; onChange: (ids: string[]) => void; readOnly: boolean }) {
  const [add, setAdd] = useState("");
  const listId = `fl-${label.replace(/\W/g, "")}`;
  return (
    <div className="val taglist">
      {ids.map((id) => (
        <span className="tag mono" key={id} style={{ fontSize: 11 }}>
          {id}
          {!readOnly && (
            <button className="chipx" onClick={() => onChange(ids.filter((x) => x !== id))} aria-label={`Remove ${id}`}>×</button>
          )}
        </span>
      ))}
      {!readOnly && (
        <>
          <input
            className="input mono"
            style={{ width: 150, fontSize: 11 }}
            list={listId}
            placeholder={`+ ${label}`}
            value={add}
            onChange={(e) => setAdd(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && all.includes(add) && !ids.includes(add)) {
                onChange([...ids, add]);
                setAdd("");
              }
            }}
          />
          <datalist id={listId}>{all.map((a) => <option key={a} value={a} />)}</datalist>
        </>
      )}
    </div>
  );
}

export function FocusModule({ startNew = false }: { startNew?: boolean }) {
  const { settings, setModule } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const editable = !!p.mod;

  const [vanillaFiles, setVanillaFiles] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [treeIdx, setTreeIdx] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(startNew);
  const [newTag, setNewTag] = useState("");
  const [pickIcon, setPickIcon] = useState(false);

  useEffect(() => {
    if (game) api.gameListFiles(game, DIR.slice(0, -1)).then(setVanillaFiles).catch((e) => setErr(String(e)));
  }, [game]);
  useEffect(() => setCreating(startNew), [startNew]);

  const modFiles = useMemo(() => (p.mod ? [...modFilesUnder(p, DIR).keys()].filter((f) => f.endsWith(".txt")) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.mod, p.revision]);
  const files = useMemo(() => [...new Set([...modFiles, ...vanillaFiles])].filter((f) => !f.endsWith("00_titlebar_styles.txt")).sort(), [modFiles, vanillaFiles]);
  const shown = files.filter((f) => f.toLowerCase().includes(filter.toLowerCase()));

  // Load the chosen file (the mod's copy when there is one).
  useEffect(() => {
    if (!file) return;
    let live = true;
    p.effective(file).then((t) => live && setText(t)).catch((e) => live && setErr(String(e)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, p.revision]);

  const parsed = useMemo(() => {
    if (!text) return null;
    try {
      return fx.parseFocusFile(text);
    } catch (e) {
      setErr(String(e));
      return null;
    }
  }, [text]);
  const tree = parsed?.trees[treeIdx] ?? parsed?.trees[0];
  const focuses = useMemo(() => [...(tree?.focuses ?? []), ...(parsed?.shared ?? [])], [tree, parsed]);
  const pos = useMemo(() => fx.layout(focuses), [focuses]);
  const byId = useMemo(() => new Map(focuses.map((f) => [f.id, f])), [focuses]);
  const selFocus = sel ? byId.get(sel) : undefined;

  // Focus names: the game's text, with the mod's own lines on top.
  const modLoc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.mod, p.revision]);
  useEffect(() => {
    if (!game || !focuses.length) return;
    const keys = focuses.flatMap((f) => [f.text ?? f.id, `${f.text ?? f.id}_desc`]);
    (async () => {
      const got = await api.locGet(game, "english", keys);
      // Names that only point at another key, like "$GER_czech_friend$", need a second look-up.
      const refs = [...new Set(Object.values(got).flatMap((v) => [...v.matchAll(/\$([A-Za-z0-9_.]+)\$/g)].map((m) => m[1])))];
      const more = refs.length ? await api.locGet(game, "english", refs) : {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(got)) out[k] = v.replace(/\$([A-Za-z0-9_.]+)\$/g, (m, r) => more[r] ?? m);
      setNames(out);
    })().catch(() => {});
  }, [game, focuses]);
  const textKey = (id: string) => byId.get(id)?.text ?? id;
  const nameOf = (id: string) => locToText(modLoc.get(textKey(id)) ?? names[textKey(id)] ?? id);
  const descOf = (id: string) => locToText(modLoc.get(`${textKey(id)}_desc`) ?? names[`${textKey(id)}_desc`] ?? "");

  const edit = useCallback(
    async (label: string, fn: (t: string) => string) => {
      if (!file || !editable) return;
      try {
        const base = await p.effective(file);
        const next = fn(base);
        if (next !== base) p.apply(label, { [file]: next });
      } catch (e) {
        setErr(String(e));
      }
    },
    [file, editable, p],
  );

  // View: pan and zoom.
  const [view, setView] = useState({ x: 40, y: 40, k: 0.7 });
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: "pan" | "node"; id?: string; sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number } | null>(null);

  const bounds = useMemo(() => {
    let minX = 0, maxX = 0, maxY = 0;
    for (const v of pos.values()) {
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      maxY = Math.max(maxY, v.y);
    }
    return { minX, maxX, maxY };
  }, [pos]);

  useEffect(() => {
    // Fit the tree's width when a new tree opens.
    const el = svgRef.current;
    if (!el || !focuses.length) return;
    const w = el.clientWidth;
    const span = (bounds.maxX - bounds.minX + 2) * GX;
    const k = Math.max(0.25, Math.min(1, w / span));
    setView({ x: (w - span * k) / 2 - bounds.minX * GX * k + GX * k * 0.5, y: 30, k });
    setSel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, treeIdx, focuses.length > 0]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      setView((v) => {
        const k = Math.max(0.15, Math.min(2.5, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [text]);

  const toGrid = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: Math.round((clientX - r.left - view.x) / view.k / GX), y: Math.round((clientY - r.top - view.y) / view.k / GY) };
  };

  const onDown = (e: React.PointerEvent, id?: string) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { kind: id && editable ? "node" : "pan", id, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
    if (id) setSel(id);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 4) d.moved = true;
    if (!d.moved) return;
    if (d.kind === "pan") setView((v) => ({ ...v, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy }));
    else if (d.id) setGhost({ id: d.id, ...toGrid(e.clientX, e.clientY) });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind === "node" && d.moved && ghost && d.id) {
      const f = byId.get(d.id)!;
      const parent = f.relativeTo ? pos.get(f.relativeTo) : undefined;
      const nx = ghost.x - (parent?.x ?? 0), ny = ghost.y - (parent?.y ?? 0);
      if (nx !== f.x || ny !== f.y) void edit(`Move ${d.id}`, (t) => fx.setFocusPosition(t, d.id!, nx, ny));
    }
    if (d && !d.moved && !d.id) setSel(null);
    setGhost(null);
  };

  const at = (id: string) => (ghost?.id === id ? ghost : pos.get(id)) ?? { x: 0, y: 0 };
  const cx = (id: string) => at(id).x * GX + GX / 2;
  const cy = (id: string) => at(id).y * GY;

  const addChild = () => {
    if (!tree) return;
    const base = selFocus ? selFocus.id : null;
    let n = 1;
    const prefix = `${tree.country || "KW"}_new_focus`;
    while (byId.has(`${prefix}_${n}`)) n++;
    const id = `${prefix}_${n}`;
    // Put it in the first free spot below the parent: straight down, then alternately left and right.
    const taken = new Set([...pos.values()].map((v) => `${v.x},${v.y}`));
    const at = base ? pos.get(base)! : { x: 0, y: bounds.maxY };
    let dx = 0;
    for (let k = 1; taken.has(`${at.x + dx},${at.y + 1}`) && k < 40; k++) dx = k % 2 ? (k + 1) / 2 : -k / 2;
    void edit(`Add focus ${id}`, (t) =>
      fx.addFocus(t, tree.id, fx.newFocusText({ id, icon: "GFX_goal_generic_political_pressure", x: base ? dx : 0, y: base ? 1 : bounds.maxY + 1, cost: 10, relativeTo: base, prerequisite: base })),
    ).then(() => setSel(id));
  };

  const createTree = async () => {
    const tag = newTag.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9]{2}$/.test(tag) || !p.mod) return;
    const rel = `${DIR}${tag.toLowerCase()}_kaiserwerk.txt`;
    if (p.current(rel) !== null) return setErr(`${rel} already exists in your mod`);
    p.apply(`New focus tree for ${tag}`, {
      [rel]: fx.newTreeFile(tag, `${tag.toLowerCase()}_focus`, `${tag}_first_focus`),
      [LOC_FILE]: setLocKey(setLocKey(p.current(LOC_FILE) ?? "", "english", `${tag}_first_focus`, "Our First Steps"), "english", `${tag}_first_focus_desc`, "Where it all begins."),
    });
    setCreating(false);
    setFile(rel);
    setTreeIdx(0);
  };

  const setIcon = async (focusId: string, r: PickResult) => {
    if (!file || !editable) return;
    const base = await p.effective(file);
    p.apply(`Icon of ${focusId}`, { ...r.files, [file]: fx.setFocusValue(base, focusId, "icon", r.name) });
    setPickIcon(false);
  };

  const ro = !editable;
  const allIds = focuses.map((f) => f.id);
  const icons = useSprites(focuses.map((f) => f.icon));
  const sugg = useMemo(() => ({ focus: allIds }), [allIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="focusview">
      <aside className="filepanel">
        <div className="searchbox static" style={{ margin: 8 }}>
          <Search size={14} />
          <input placeholder="Find a tree file" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        {editable && (
          <button className="btn sm" style={{ margin: "0 8px 8px" }} onClick={() => setCreating(true)}>
            <FilePlus2 size={13} /> New focus tree
          </button>
        )}
        <div className="files">
          {shown.map((f) => (
            <button key={f} className={`${f === file ? "on" : ""} ${modFiles.includes(f) ? "mine" : ""}`} onClick={() => { setFile(f); setTreeIdx(0); setCreating(false); }}>
              {f.slice(DIR.length).replace(/\.txt$/, "").replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </aside>

      <div className="focusstage">
        {creating ? (
          <div className="empty">
            <div className="inner">
              <h2>New focus tree</h2>
              {!editable ? (
                <>
                  <p>A new tree goes into your mod. Create or open one first.</p>
                  <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
                </>
              ) : (
                <>
                  <p>Which country is it for? It starts with one focus; add the rest from there.</p>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <input className="input mono" style={{ width: 90 }} maxLength={3} placeholder="TAG" value={newTag} onChange={(e) => setNewTag(e.target.value.toUpperCase())} />
                    <button className="btn primary" disabled={!/^[A-Z][A-Z0-9]{2}$/.test(newTag)} onClick={() => void createTree()}>Create tree</button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : !file ? (
          <div className="empty"><div className="inner"><h2>Pick a focus tree</h2><p>{files.length} tree files from your game{modFiles.length ? " and your mod" : ""}.</p></div></div>
        ) : (
          <>
            <svg ref={svgRef} className="focussvg" onPointerDown={(e) => onDown(e)} onPointerMove={onMove} onPointerUp={onUp}>
              <defs>
                <linearGradient id="fgold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#E3C277" />
                  <stop offset="1" stopColor="#9C7A33" />
                </linearGradient>
              </defs>
              <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                {focuses.flatMap((f) =>
                  f.prerequisites.flatMap((g, gi) =>
                    g.filter((pid) => byId.has(pid)).map((pid) => {
                      const x1 = cx(pid), y1 = cy(pid) + 62, x2 = cx(f.id), y2 = cy(f.id) + 4, my = (y1 + y2) / 2;
                      return <path key={`${f.id}-${gi}-${pid}`} className={`flink ${g.length > 1 ? "or" : ""}`} d={`M${x1},${y1} V${my} H${x2} V${y2}`} />;
                    }),
                  ),
                )}
                {focuses.flatMap((f) =>
                  f.exclusive.filter((o) => byId.has(o) && f.id < o).map((o) => (
                    <g key={`x-${f.id}-${o}`} className="fexcl">
                      <line x1={cx(f.id)} y1={cy(f.id) + 30} x2={cx(o)} y2={cy(o) + 30} />
                      <circle cx={(cx(f.id) + cx(o)) / 2} cy={(cy(f.id) + cy(o)) / 2 + 30} r={9} />
                      <text x={(cx(f.id) + cx(o)) / 2} y={(cy(f.id) + cy(o)) / 2 + 34} textAnchor="middle">!</text>
                    </g>
                  )),
                )}
                {focuses.map((f) => {
                  const x = cx(f.id), y = cy(f.id);
                  const name = nameOf(f.id);
                  return (
                    <g key={f.id} className={`fnode ${sel === f.id ? "sel" : ""} ${ghost?.id === f.id ? "drag" : ""} ${f.shared ? "shared" : ""}`} transform={`translate(${x},${y})`} onPointerDown={(e) => onDown(e, f.id)}>
                      <title>{`${name}\n${f.id} · ${f.cost * 7} days`}</title>
                      <rect x={-30} y={4} width={60} height={52} rx={6} className="ficon" />
                      {icons.get(f.icon) ? (
                        <image href={icons.get(f.icon)} x={-29} y={5} width={58} height={50} preserveAspectRatio="xMidYMid slice" />
                      ) : (
                        <text y={38} textAnchor="middle" className="finit">{(name.match(/\b\w/g) ?? ["?"]).slice(0, 2).join("").toUpperCase()}</text>
                      )}
                      <rect x={-46} y={60} width={92} height={30} rx={3} className="flabel" />
                      <foreignObject x={-46} y={60} width={92} height={30}>
                        <div className="fname">{name}</div>
                      </foreignObject>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="floating focusbar">
              {parsed && parsed.trees.length > 1 && (
                <select className="input" style={{ width: 200 }} value={treeIdx} onChange={(e) => setTreeIdx(Number(e.target.value))}>
                  {parsed.trees.map((t, i) => <option key={t.id} value={i}>{t.id}</option>)}
                </select>
              )}
              <span className="muted">{tree?.id} · {tree?.country || "any country"} · {focuses.length} focuses</span>
              {editable && (
                <button className="btn sm" onClick={addChild} title={selFocus ? "Add a focus below the selected one" : "Add a focus at the bottom"}>
                  <GitBranchPlus size={13} /> {selFocus ? "Add child focus" : "Add focus"}
                </button>
              )}
              <button className="btn sm ghost" onClick={() => setView((v) => ({ ...v, k: Math.min(2.5, v.k * 1.25) }))}><Plus size={14} /></button>
              <button className="btn sm ghost" onClick={() => setView((v) => ({ ...v, k: Math.max(0.15, v.k / 1.25) }))}><Minus size={14} /></button>
            </div>
          </>
        )}
        {err && <div className="floating errbar" onClick={() => setErr(null)}>{err}</div>}
      </div>

      <aside className="inspector">
        {!selFocus ? (
          <>
            <div className="eyebrow">Focus tree</div>
            <h2>{tree?.id ?? "No tree open"}</h2>
            {tree && <div className="sub mono">{file}</div>}
            <section className="muted">
              Click a focus to edit it. Drag empty space to pan, scroll to zoom{editable ? ", and drag a focus to move it" : ""}.
              {!editable && " Open a mod to make changes; the game's files stay read only."}
            </section>
          </>
        ) : (
          <>
            <div className="eyebrow">Focus{editable ? " · editing" : ""}</div>
            <h2>
              {editable ? (
                <CommitInput value={nameOf(selFocus.id)} onCommit={(v) => p.apply(`Name of ${selFocus.id}`, { [LOC_FILE]: setLocKey(p.current(LOC_FILE) ?? "", "english", selFocus.id, v) })} />
              ) : (
                nameOf(selFocus.id)
              )}
            </h2>
            <div className="sub mono">{selFocus.id}</div>
            <div className="field"><label>Description</label><div className="val">
              {editable ? <ScriptBox value={descOf(selFocus.id)} onCommit={(v) => p.apply(`Description of ${selFocus.id}`, { [LOC_FILE]: setLocKey(p.current(LOC_FILE) ?? "", "english", `${selFocus.id}_desc`, v) })} /> : <span className="muted">{descOf(selFocus.id) || "—"}</span>}
            </div></div>
            <div className="numgrid">
              <label><span>Cost (×7 days)</span><CommitInput type="number" width={64} value={selFocus.cost} onCommit={(v) => void edit(`Cost of ${selFocus.id}`, (t) => fx.setFocusValue(t, selFocus.id, "cost", Math.max(0, Number(v) || 0)))} /></label>
              <label><span>Days</span><span className="mono">{selFocus.cost * 7}</span></label>
              <label><span>x</span><CommitInput type="number" width={64} value={selFocus.x} onCommit={(v) => void edit(`Move ${selFocus.id}`, (t) => fx.setFocusPosition(t, selFocus.id, Number(v) || 0, selFocus.y))} /></label>
              <label><span>y</span><CommitInput type="number" width={64} value={selFocus.y} onCommit={(v) => void edit(`Move ${selFocus.id}`, (t) => fx.setFocusPosition(t, selFocus.id, selFocus.x, Number(v) || 0))} /></label>
            </div>
            <div className="field"><label>Icon</label><div className="val" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {icons.get(selFocus.icon) && <img className="iconthumb" src={icons.get(selFocus.icon)} alt="" />}
              <CommitInput value={selFocus.icon} onCommit={(v) => void edit(`Icon of ${selFocus.id}`, (t) => fx.setFocusValue(t, selFocus.id, "icon", v.trim()))} />
              {editable && <button className="btn sm" onClick={() => setPickIcon(true)}><ImageIcon size={13} /> Change</button>}
            </div></div>
            <div className="field"><label>Placed from</label><div className="val mono" style={{ fontSize: 12 }}>{selFocus.relativeTo ?? "tree origin"}</div></div>
            <section>
              <div className="eyebrow">Requires</div>
              {(selFocus.prerequisites.length ? selFocus.prerequisites : [[]]).map((g, gi) => (
                <FocusList key={gi} label={gi ? "and" : "focus"} ids={g} all={allIds.filter((x) => x !== selFocus.id)} readOnly={ro}
                  onChange={(ids) => void edit(`Requirements of ${selFocus.id}`, (t) => fx.setPrerequisites(t, selFocus.id, selFocus.prerequisites.length ? selFocus.prerequisites.map((x, k) => (k === gi ? ids : x)) : [ids]))} />
              ))}
              <div className="muted" style={{ fontSize: 11 }}>Focuses in one row: any of them is enough.</div>
            </section>
            <section>
              <div className="eyebrow">Mutually exclusive with</div>
              <FocusList label="focus" ids={selFocus.exclusive} all={allIds.filter((x) => x !== selFocus.id)} readOnly={ro} onChange={(ids) => void edit(`Exclusions of ${selFocus.id}`, (t) => fx.setExclusive(t, selFocus.id, ids))} />
            </section>
            <section>
              <div className="eyebrow">Completion reward</div>
              <ScriptBuilder kind="effect" suggestions={sugg} value={selFocus.reward} readOnly={ro} placeholder="No reward yet." onCommit={(v) => void edit(`Reward of ${selFocus.id}`, (t) => fx.setFocusBlock(t, selFocus.id, "completion_reward", v))} />
            </section>
            <section>
              <div className="eyebrow">Available when</div>
              <ScriptBuilder kind="trigger" suggestions={sugg} value={selFocus.available} readOnly={ro} placeholder="Always available." onCommit={(v) => void edit(`Availability of ${selFocus.id}`, (t) => fx.setFocusBlock(t, selFocus.id, "available", v))} />
            </section>
            <section>
              <div className="eyebrow">Bypassed when</div>
              <ScriptBuilder kind="trigger" suggestions={sugg} value={selFocus.bypass} readOnly={ro} placeholder="Never bypassed." onCommit={(v) => void edit(`Bypass of ${selFocus.id}`, (t) => fx.setFocusBlock(t, selFocus.id, "bypass", v))} />
            </section>
            {editable && (
              <button className="btn sm danger" onClick={() => { const id = selFocus.id; setSel(null); void edit(`Delete ${id}`, (t) => fx.removeFocus(t, id)); }}>
                <Trash2 size={13} /> Delete focus
              </button>
            )}
          </>
        )}
      </aside>
      {pickIcon && selFocus && (
        <IconPicker kind={FOCUS_ICON} current={selFocus.icon} suggestName={nameOf(selFocus.id)} onClose={() => setPickIcon(false)} onPick={(r) => void setIcon(selFocus.id, r)} />
      )}
    </div>
  );
}
