// Custom windows: place a panel, texts, pictures and buttons on a mock-up of the screen by dragging.
// Buttons run effects you build by clicking. The game's gui, sprite and scripted GUI files are made for you.
import { Image as ImageIcon, MousePointerClick, Plus, Trash2, Type } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { encodeDds } from "../../shared/dds";
import { toBase64 } from "../../shared/flag";
import {
  ANCHORS, SCREEN, buttonTexture, checkWindows, newElement, newWindow, panelTexture, parseWindows, windowFiles, WINDOWS_FILE, WINDOWS_LOC,
  type Anchor, type ElementKind, type Win, type WinElement,
} from "../../shared/windows";
import { ScriptBuilder } from "../components/ScriptBuilder";
import { useProject } from "../lib/project";

const SCALE = 0.5;
const rgb = (c: [number, number, number]) => `rgb(${c.join(",")})`;
const toHex = (c: [number, number, number]) => "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const anchorPoint = (a: Anchor) => ({ x: a === "UPPER_RIGHT" || a === "LOWER_RIGHT" ? SCREEN.width : a === "CENTER" ? SCREEN.width / 2 : 0, y: a === "LOWER_LEFT" || a === "LOWER_RIGHT" ? SCREEN.height : a === "CENTER" ? SCREEN.height / 2 : 0 });

function drawPanel(w: number, h: number, c: [number, number, number]) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, rgb(c.map((x) => Math.min(255, x + 18)) as [number, number, number]));
  grad.addColorStop(1, rgb(c.map((x) => Math.max(0, x - 8)) as [number, number, number]));
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#c9a24a"; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
  g.strokeStyle = "#5b4a22"; g.lineWidth = 1; g.strokeRect(5.5, 5.5, w - 11, h - 11);
  return cv;
}
function drawButton(w: number, h: number) {
  const cv = document.createElement("canvas");
  cv.width = w * 2; cv.height = h;
  const g = cv.getContext("2d")!;
  for (let f = 0; f < 2; f++) {
    g.fillStyle = f ? "#2a3d66" : "#1b2a4a"; g.fillRect(f * w, 0, w, h);
    g.strokeStyle = f ? "#f0d890" : "#c9a24a"; g.lineWidth = 2; g.strokeRect(f * w + 1, 1, w - 2, h - 2);
  }
  return cv;
}
const dds = (cv: HTMLCanvasElement) => {
  const d = cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height);
  return toBase64(encodeDds({ width: d.width, height: d.height, rgba: d.data }));
};

export function WindowsModule() {
  const p = useProject();
  const editable = !!p.mod;
  const text = p.current(WINDOWS_FILE);
  const saved = useMemo(() => parseWindows(text), [text]);
  const [list, setList] = useState<Win[]>(saved);
  const [syncedText, setSyncedText] = useState(text);
  if (text !== syncedText) { setSyncedText(text); setList(saved); }
  const [sel, setSel] = useState<string | null>(saved[0]?.id ?? null);
  const [selEl, setSelEl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const win = list.find((w) => w.id === sel) ?? null;
  const el = win?.elements.find((e) => e.id === selEl) ?? null;
  const dirty = JSON.stringify(list) !== JSON.stringify(saved);
  const problems = useMemo(() => checkWindows(list), [list]);

  const setWin = (patch: Partial<Win>) => setList((l) => l.map((w) => (w.id === sel ? { ...w, ...patch } : w)));
  const setEl = (id: string, patch: Partial<WinElement>) => setList((l) => l.map((w) => (w.id === sel ? { ...w, elements: w.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) } : w)));

  const drag = useRef<{ kind: "win" | "el"; id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);
  const down = (e: React.PointerEvent, kind: "win" | "el", id: string, ox: number, oy: number) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, id, sx: e.clientX, sy: e.clientY, ox, oy };
    if (kind === "el") setSelEl(id); else setSelEl(null);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const nx = Math.round((d.ox + (e.clientX - d.sx) / SCALE) / 2) * 2, ny = Math.round((d.oy + (e.clientY - d.sy) / SCALE) / 2) * 2;
    if (d.kind === "win") setWin({ x: nx, y: ny }); else setEl(d.id, { x: Math.max(0, nx), y: Math.max(0, ny) });
  };
  const up = () => { drag.current = null; };

  const add = (kind: ElementKind) => { if (!win) return; const ne = newElement(win, kind); setWin({ elements: [...win.elements, ne] }); setSelEl(ne.id); };
  const addWindow = () => {
    let n = list.length + 1;
    while (list.some((w) => w.id === `window${n}`)) n++;
    const w = newWindow(`window${n}`);
    setList([...list, w]); setSel(w.id); setSelEl(null);
  };
  const changeAnchor = (a: Anchor) => {
    if (!win) return;
    const o = anchorPoint(win.anchor), n = anchorPoint(a);
    setWin({ anchor: a, x: win.x + o.x - n.x, y: win.y + o.y - n.y });
  };

  const save = () => {
    if (!editable) return;
    const files: Record<string, string | null> = { ...windowFiles(list, p.current(WINDOWS_LOC) ?? "") };
    for (const w of list) {
      files[panelTexture(w.id)] = dds(drawPanel(w.w, w.h, w.color));
      for (const e of w.elements.filter((x) => x.kind === "button")) files[buttonTexture(w.id, e.id)] = dds(drawButton(e.w, e.h));
    }
    // pictures of windows or buttons that no longer exist
    for (const w of saved) {
      const now = list.find((x) => x.id === w.id);
      if (!now) files[panelTexture(w.id)] = null;
      for (const e of w.elements.filter((x) => x.kind === "button")) if (!now?.elements.some((y) => y.id === e.id && y.kind === "button")) files[buttonTexture(w.id, e.id)] = null;
    }
    p.apply("Change custom windows", files);
    setMsg("Saved. Windows with no condition are always on screen; use the condition to show them only when you want.");
  };

  const a = win ? anchorPoint(win.anchor) : { x: 0, y: 0 };
  return (
    <div className="page wide">
      <div className="eyebrow">Look and sound</div>
      <h2>Custom windows</h2>
      <p className="lead">Build your own panel with texts, pictures and buttons. Drag things on the mock-up of the screen. A button runs the effects you pick for it.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "200px minmax(500px, 1fr) 300px" }}>
        <div className="card">
          <div className="row between"><h3>Windows</h3><button className="btn primary sm" disabled={!editable} onClick={addWindow}><Plus size={13} /></button></div>
          <div className="charcountrylist">{list.map((w) => <button key={w.id} className={sel === w.id ? "on" : ""} onClick={() => { setSel(w.id); setSelEl(null); }}>{w.title || w.id}</button>)}{!list.length && <p className="muted">None yet.</p>}</div>
          {win && (
            <>
              <div className="eyebrow">Add to {win.title || win.id}</div>
              <div className="pillrow">
                <button className="pill selectable" onClick={() => add("button")}><MousePointerClick size={12} /> Button</button>
                <button className="pill selectable" onClick={() => add("text")}><Type size={12} /> Text</button>
                <button className="pill selectable" onClick={() => add("image")}><ImageIcon size={12} /> Picture</button>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <div className="winscreen" style={{ width: SCREEN.width * SCALE, height: SCREEN.height * SCALE }} onPointerMove={move} onPointerUp={up} onPointerDown={() => setSelEl(null)}>
            <div className="winscreen-top">top bar</div>
            {win && (
              <div className="winpanel" style={{ left: (a.x + win.x) * SCALE, top: (a.y + win.y) * SCALE, width: win.w * SCALE, height: win.h * SCALE, background: rgb(win.color) }} onPointerDown={(e) => down(e, "win", win.id, win.x, win.y)}>
                <div className="wintitle">{win.title}</div>
                {win.elements.map((e) => (
                  <div key={e.id} className={`winel ${e.kind} ${selEl === e.id ? "on" : ""}`} style={{ left: e.x * SCALE, top: e.y * SCALE, width: e.w * SCALE, height: e.h * SCALE }} onPointerDown={(ev) => down(ev, "el", e.id, e.x, e.y)}>
                    {e.kind === "image" ? <ImageIcon size={14} /> : e.text}
                  </div>
                ))}
              </div>
            )}
            {!win && <div className="muted" style={{ padding: 20 }}>Make a window to start.</div>}
          </div>
          <p className="muted" style={{ fontSize: 12 }}>The grey box is the 1920×1080 screen at half size. Drag the panel or anything inside it.</p>
        </div>

        <div className="card chared">
          {!win && <p className="muted">Pick a window.</p>}
          {win && !el && (
            <>
              <h3>Window</h3>
              <div className="field"><label>Title</label><div className="val"><input className="input" value={win.title} onChange={(e) => setWin({ title: e.target.value })} /></div></div>
              <div className="field"><label>Size</label><div className="val"><input type="number" className="input" style={{ width: 80 }} value={win.w} onChange={(e) => setWin({ w: Math.max(80, Number(e.target.value) || 80) })} /> × <input type="number" className="input" style={{ width: 80 }} value={win.h} onChange={(e) => setWin({ h: Math.max(60, Number(e.target.value) || 60) })} /></div></div>
              <div className="field"><label>Stuck to</label><div className="val"><select className="input" value={win.anchor} onChange={(e) => changeAnchor(e.target.value as Anchor)}>{ANCHORS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></div></div>
              <div className="field"><label>Colour</label><div className="val"><input type="color" value={toHex(win.color)} onChange={(e) => setWin({ color: fromHex(e.target.value) })} /></div></div>
              <div className="eyebrow">Show only when</div>
              <ScriptBuilder kind="trigger" value={win.visible} placeholder="Always shown." onCommit={(v) => setWin({ visible: v })} />
              <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => { setList((l) => l.filter((w) => w.id !== win.id)); setSel(null); }}><Trash2 size={13} /> Delete window</button>
            </>
          )}
          {win && el && (
            <>
              <h3>{el.kind === "button" ? "Button" : el.kind === "text" ? "Text" : "Picture"}</h3>
              {el.kind !== "image" && <div className="field"><label>Words</label><div className="val"><input className="input" value={el.text} onChange={(e) => setEl(el.id, { text: e.target.value })} /></div></div>}
              {el.kind === "image" && <div className="field"><label>Picture</label><div className="val"><input className="input mono" placeholder="GFX_… name" value={el.sprite} onChange={(e) => setEl(el.id, { sprite: e.target.value.trim() })} /></div></div>}
              <div className="field"><label>Size</label><div className="val"><input type="number" className="input" style={{ width: 70 }} value={el.w} onChange={(e) => setEl(el.id, { w: Math.max(8, Number(e.target.value) || 8) })} /> × <input type="number" className="input" style={{ width: 70 }} value={el.h} onChange={(e) => setEl(el.id, { h: Math.max(8, Number(e.target.value) || 8) })} /></div></div>
              <div className="field"><label>Place</label><div className="val"><input type="number" className="input" style={{ width: 70 }} value={el.x} onChange={(e) => setEl(el.id, { x: Number(e.target.value) || 0 })} /> , <input type="number" className="input" style={{ width: 70 }} value={el.y} onChange={(e) => setEl(el.id, { y: Number(e.target.value) || 0 })} /></div></div>
              {el.kind === "button" && (<><div className="eyebrow">When pressed</div><ScriptBuilder kind="effect" value={el.effect} placeholder="Nothing yet. Press Add." onCommit={(v) => setEl(el.id, { effect: v })} /></>)}
              <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => { setWin({ elements: win.elements.filter((x) => x.id !== el.id) }); setSelEl(null); }}><Trash2 size={13} /> Remove</button>
            </>
          )}
        </div>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="row">
          <button className="btn primary" disabled={!editable || !dirty} onClick={save}>Save windows</button>
          {dirty && <span className="muted">Unsaved changes</span>}
          {msg && !dirty && <span className="muted">{msg}</span>}
        </div>
        {problems.map((x, i) => <div key={i} className="warn" style={{ fontSize: 12 }}>Note: {x}</div>)}
      </div>
    </div>
  );
}
