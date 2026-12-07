// Pick a picture for a focus (or later an idea, decision, ...): one of the game's own, one made in the
// game's style from a symbol, or your own image. New pictures go into the mod as .dds plus a sprite entry.
import { Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { addSpriteDef, encodeDds, parseSprites } from "../../shared/dds";
import { toBase64 } from "../../shared/flag";
import { api } from "../lib/api";
import { FOCUS_ART, PALETTES, SYMBOLS, canvasToImage, loadPicture, renderArt, type ArtSpec } from "../lib/iconArt";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";

export interface IconKind {
  label: string;
  width: number;
  height: number;
  /** sprite name prefix for new pictures */
  prefix: string;
  /** folder in the mod for the .dds files */
  dir: string;
  /** the mod's sprite definition file */
  gfxFile: string;
  /** the game's sprite definition files to browse */
  browse: string[];
  /** a second, smaller picture made at the same time (its sprite is the main name plus the suffix) */
  small?: { width: number; height: number; suffix: string };
  /** only list sprites whose name matches */
  only?: RegExp;
  /** the picture is a strip of this many identical frames side by side (the second one brightened) */
  frames?: number;
}

export const FOCUS_ICON: IconKind = {
  label: "Focus icon",
  ...FOCUS_ART,
  prefix: "GFX_focus_kw_",
  dir: "gfx/interface/goals/",
  gfxFile: "interface/kaiserwerk_goals.gfx",
  browse: ["interface/goals.gfx"],
};

export const IDEA_ICON: IconKind = {
  label: "Idea picture",
  width: 60,
  height: 68,
  prefix: "GFX_idea_kw_",
  dir: "gfx/interface/ideas/",
  gfxFile: "interface/kaiserwerk_ideas.gfx",
  browse: ["interface/ideas.gfx"],
};

export const EVENT_PICTURE: IconKind = {
  label: "Event picture",
  width: 397,
  height: 153,
  prefix: "GFX_report_event_kw_",
  dir: "gfx/event_pictures/",
  gfxFile: "interface/kaiserwerk_eventpictures.gfx",
  browse: ["interface/eventpictures.gfx"],
};

export const DECISION_ICON: IconKind = {
  label: "Decision icon",
  width: 33,
  height: 32,
  prefix: "GFX_decision_kw_",
  dir: "gfx/interface/decisions/",
  gfxFile: "interface/kaiserwerk_decisions.gfx",
  browse: ["interface/decisions.gfx"],
  only: /^GFX_decision_(?!category)/i,
};

export const CATEGORY_ICON: IconKind = {
  label: "Category icon",
  width: 51,
  height: 40,
  prefix: "GFX_decision_category_kw_",
  dir: "gfx/interface/decisions/",
  gfxFile: "interface/kaiserwerk_decisions.gfx",
  browse: ["interface/decisions.gfx"],
  only: /^GFX_decision_category/i,
};

export const RADIO_ART: IconKind = {
  label: "Station picture",
  width: 152,
  height: 120,
  frames: 2,
  prefix: "GFX_radio_kw_",
  dir: "gfx/interface/topbar/musicplayer/",
  gfxFile: "interface/kaiserwerk_radio_art.gfx",
  browse: [],
};

export const PORTRAIT: IconKind = {
  label: "Portrait",
  width: 156,
  height: 210,
  small: { width: 34, height: 51, suffix: "_small" },
  prefix: "GFX_portrait_kw_",
  dir: "gfx/leaders/KW/",
  gfxFile: "interface/kaiserwerk_portraits.gfx",
  browse: ["interface/_leader_portraits.gfx"],
  only: /^GFX_portrait_(?!.*_small$)/i,
};

export const IDEOLOGY_ICON: IconKind = {
  label: "Ideology icon",
  width: 40,
  height: 40,
  prefix: "GFX_ideology_",
  dir: "gfx/interface/ideologies/",
  gfxFile: "interface/kaiserwerk_ideologies.gfx",
  browse: ["interface/ideologies.gfx"],
  only: /^GFX_ideology_/i,
};

export const BOOKMARK_PICTURE: IconKind = {
  label: "Start date picture",
  width: 1366,
  height: 768,
  prefix: "GFX_select_date_kw_",
  dir: "gfx/interface/bookmarks/",
  gfxFile: "interface/kaiserwerk_bookmarks.gfx",
  browse: ["interface/countrybookmarks.gfx", "interface/bookmarks.gfx"],
  only: /^GFX_select_date_/i,
};

export interface PickResult {
  /** the large sprite; a small one is name + the kind's suffix */
  name: string;
  /** files to write into the mod (path -> content; .dds as base64) */
  files: Record<string, string>;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

export function IconPicker({ kind, current, suggestName, onPick, onClose }: { kind: IconKind; current: string; suggestName: string; onPick: (r: PickResult) => void; onClose: () => void }) {
  const { settings } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [tab, setTab] = useState<"game" | "make">("game");
  const [all, setAll] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState(current);

  // sprite names: the game's, plus the mod's own
  useEffect(() => {
    if (!game) return;
    let live = true;
    (async () => {
      const names = new Set<string>();
      for (const f of kind.browse) for (const k of parseSprites(await api.gameReadFile(game, f).catch(() => "")).keys()) names.add(k);
      for (const [, t] of modFilesUnder(p, "interface/")) for (const k of parseSprites(t).keys()) names.add(k);
      if (live) setAll([...names].filter((n) => !/_shine(_|$)/i.test(n) && (!kind.only || kind.only.test(n))).sort());
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? all.filter((n) => n.toLowerCase().includes(t)) : all;
    return list.slice(0, 72);
  }, [all, q]);
  const gameUrls = useSprites(shown, kind.browse);

  // ---- generator
  const [name, setName] = useState(suggestName);
  const [symbol, setSymbol] = useState<string | null>("star");
  const [palette, setPalette] = useState("imperial");
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [pictureName, setPictureName] = useState("");
  const [tone, setTone] = useState(0.6);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [rounded, setRounded] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const spec: ArtSpec = { width: kind.width, height: kind.height, palette, symbol, picture, tone, zoom, panX, panY, rounded };
  const specKey = JSON.stringify({ ...spec, picture: picture?.src ?? null });
  useEffect(() => {
    if (tab === "make" && canvas.current) renderArt(canvas.current, spec).catch((e) => setErr(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, specKey]);

  const spriteName = `${kind.prefix}${slug(name) || "icon"}`;
  const useGenerated = async () => {
    const c = document.createElement("canvas");
    await renderArt(c, spec);
    let sheet = c;
    if (kind.frames && kind.frames > 1) {
      sheet = document.createElement("canvas");
      sheet.width = c.width * kind.frames;
      sheet.height = c.height;
      const sx = sheet.getContext("2d")!;
      for (let i = 0; i < kind.frames; i++) {
        sx.filter = i ? "brightness(1.35) saturate(1.15)" : "none";
        sx.drawImage(c, i * c.width, 0);
      }
    }
    const bytes = encodeDds(canvasToImage(sheet));
    const texture = `${kind.dir}${spriteName.replace(/^GFX_/, "")}.dds`;
    const files: Record<string, string> = { [texture]: toBase64(bytes) };
    let gfx = addSpriteDef(p.current(kind.gfxFile) ?? "", spriteName, texture);
    if (kind.small) {
      const sc = document.createElement("canvas");
      await renderArt(sc, { ...spec, width: kind.small.width, height: kind.small.height });
      const sName = spriteName + kind.small.suffix;
      const sTex = `${kind.dir}${sName.replace(/^GFX_/, "")}.dds`;
      files[sTex] = toBase64(encodeDds(canvasToImage(sc)));
      gfx = addSpriteDef(gfx, sName, sTex);
    }
    onPick({ name: spriteName, files: { ...files, [kind.gfxFile]: gfx } });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPicture(await loadPicture(f));
      setPictureName(f.name);
      setErr(null);
      if (symbol) setSymbol(null);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal iconpicker">
        <div className="modal-head">
          <h3>{kind.label}</h3>
          <button className="iconbtn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="tabs">
          <button className={tab === "game" ? "on" : ""} onClick={() => setTab("game")}>Pick an existing one</button>
          <button className={tab === "make" ? "on" : ""} onClick={() => setTab("make")}>Make your own</button>
        </div>

        {tab === "game" ? (
          <>
            <input className="input" autoFocus placeholder={`Search ${all.length.toLocaleString()} icons (try "navy", "industry", "GER")`} value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="icongrid">
              {shown.map((n) => (
                <button key={n} className={`iconcell ${n === chosen ? "on" : ""}`} title={n} onClick={() => setChosen(n)} onDoubleClick={() => onPick({ name: n, files: {} })}>
                  {gameUrls.get(n) ? <img src={gameUrls.get(n)} alt={n} /> : <span className="muted">…</span>}
                  <span>{n.replace(/^GFX_(focus_|goal_)?/, "")}</span>
                </button>
              ))}
              {!shown.length && <div className="muted" style={{ padding: 12 }}>No icon matches.</div>}
            </div>
            <div className="modal-foot">
              <span className="muted mono" style={{ fontSize: 11 }}>{chosen}</span>
              <button className="btn primary" disabled={!chosen || chosen === current} onClick={() => onPick({ name: chosen, files: {} })}>Use this icon</button>
            </div>
          </>
        ) : (
          <>
            <div className="make">
              <div className="make-preview">
                <canvas ref={canvas} style={{ width: kind.width * 3, height: kind.height * 3 }} className="art-canvas" />
                <div className="muted" style={{ fontSize: 11 }}>{kind.width}×{kind.height} px, as the game shows it</div>
              </div>
              <div className="make-controls">
                <label>Name<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
                <div className="muted mono" style={{ fontSize: 11 }}>{spriteName}</div>
                <div>
                  <div className="eyebrow">Your picture (optional)</div>
                  <label className="btn sm" style={{ display: "inline-flex", gap: 6, cursor: "pointer" }}>
                    <Upload size={13} /> {picture ? "Change picture" : "Choose a picture"}
                    <input type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
                  </label>
                  {picture && <button className="btn sm ghost" onClick={() => { setPicture(null); setPictureName(""); if (!symbol) setSymbol("star"); }}>Remove</button>}
                  {pictureName && <span className="muted" style={{ fontSize: 11, marginLeft: 8 }}>{pictureName}</span>}
                </div>
                {picture && (
                  <div className="sliders">
                    <label>Zoom<input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
                    <label>Left / right<input type="range" min={-1} max={1} step={0.05} value={panX} onChange={(e) => setPanX(Number(e.target.value))} /></label>
                    <label>Up / down<input type="range" min={-1} max={1} step={0.05} value={panY} onChange={(e) => setPanY(Number(e.target.value))} /></label>
                    <label>Game look<input type="range" min={0} max={1} step={0.05} value={tone} onChange={(e) => setTone(Number(e.target.value))} /></label>
                  </div>
                )}
                <div>
                  <div className="eyebrow">Symbol{picture ? " (on top of your picture)" : ""}</div>
                  <div className="symbolgrid">
                    <button className={`symcell ${symbol === null ? "on" : ""}`} onClick={() => setSymbol(null)} title="No symbol">none</button>
                    {Object.entries(SYMBOLS).map(([k, s]) => (
                      <button key={k} className={`symcell ${symbol === k ? "on" : ""}`} onClick={() => setSymbol(k)} title={s.label}>
                        <s.icon size={18} />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="eyebrow">Colours</div>
                  <div className="pillrow">
                    {Object.entries(PALETTES).map(([k, pal]) => (
                      <button key={k} className={`pill selectable ${palette === k ? "on" : ""}`} onClick={() => setPalette(k)}>
                        <span className="swatch" style={{ background: pal.base, borderColor: pal.light }} /> {pal.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><input type="checkbox" checked={rounded} onChange={(e) => setRounded(e.target.checked)} /> Rounded corners</label>
                {err && <div className="bad" style={{ fontSize: 12 }}>{err}</div>}
              </div>
            </div>
            <div className="modal-foot">
              <span className="muted" style={{ fontSize: 11 }}>Saved into your mod as a game image; the game's files are not touched.</span>
              <button className="btn primary" disabled={!name.trim() || (!picture && !symbol)} onClick={() => void useGenerated()}>Use this icon</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
