// Look and sound: replace any picture of the game's interface, add loading screens, change sound effects
// and set the main menu theme. Everything you upload is converted to the formats the game reads.
import { ImagePlus, Music2, Play, Trash2, Upload, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { encodeDds, parseSprites } from "../../shared/dds";
import { toBase64 } from "../../shared/flag";
import {
  GUI_FILE, GUI_LOC, LOADING_SIZE, guiFiles, loadingTexture, menuPath, overrideTexture, parseGui, soundPath, tipKey, type GuiProject, type PictureOverride,
} from "../../shared/gui";
import { setLocKey } from "../../shared/stateEdit";
import { api } from "../lib/api";
import { toOgg } from "../lib/audio";
import { loadPicture, pictureRgba } from "../lib/iconArt";
import { useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";

type Tab = "pictures" | "loading" | "sounds" | "menu";
const TABS: [Tab, string][] = [["pictures", "Game pictures"], ["loading", "Loading screens"], ["sounds", "Sound effects"], ["menu", "Main menu music"]];
const QUICK = ["menu", "logo", "button", "frontend", "title", "loading", "frame"];
const SOUND_NAMES = ["click_close", "click_default", "click_ok", "ui_alert", "ui_notification"];
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "item";
const mime = (f: string) => (f.endsWith(".wav") ? "audio/wav" : "audio/ogg");

export function GuiModule() {
  const { settings } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const editable = !!p.mod;
  const g = useMemo(() => parseGui(p.current(GUI_FILE)), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tab, setTab] = useState<Tab>("pictures");
  const [msg, setMsg] = useState<string | null>(null);
  const tipOf = (id: string) => g.loading.find((l) => l.id === id)?.tip ?? "";

  const commit = (next: GuiProject, label: string, extra: Record<string, string | null> = {}) => {
    let loc = p.current(GUI_LOC) ?? "";
    for (const l of next.loading) loc = setLocKey(loc, "english", tipKey(l.id), l.tip || " ");
    const files = guiFiles(next, loc);
    p.apply(label, { ...files, ...extra });
  };

  // ---- pictures
  const [gfxFiles, setGfxFiles] = useState<string[]>([]);
  const [file, setFile] = useState("interface/mainmenu.gfx");
  const [sprites, setSprites] = useState<Map<string, { texture: string; frames: number }>>(new Map());
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => {
    if (!game) return;
    api.gameListFiles(game, "interface").then((l) => { const f = l.filter((x) => x.endsWith(".gfx")).sort(); setGfxFiles(f); }).catch(() => setGfxFiles([]));
  }, [game]);
  useEffect(() => {
    if (!game) return;
    api.gameReadFile(game, file).then((t) => setSprites(parseSprites(t))).catch(() => setSprites(new Map()));
  }, [game, file]);
  const names = useMemo(() => {
    const t = q.trim().toLowerCase();
    return [...sprites.keys()].filter((n) => !t || n.toLowerCase().includes(t)).slice(0, 60);
  }, [sprites, q]);
  const thumbs = useSprites(names.concat(g.pictures.map((x) => x.sprite)), [file, "interface/zz_kaiserwerk_overrides.gfx"]);

  const replacePicture = async (sprite: string, f: File | undefined) => {
    if (!f || !editable) return;
    try {
      const url = thumbs.get(sprite);
      const base = url ? await loadPicture(await (await fetch(url)).blob()) : null;
      const w = base?.naturalWidth || 256, h = base?.naturalHeight || 128;
      const img = await loadPicture(f);
      const id = slug(sprite.replace(/^GFX_/, ""));
      const dds = encodeDds({ width: w, height: h, rgba: pictureRgba(img, w, h) });
      const entry: PictureOverride = { sprite, from: file, width: w, height: h, frames: sprites.get(sprite)?.frames ?? 1, id };
      commit({ ...g, pictures: [...g.pictures.filter((x) => x.sprite !== sprite), entry] }, `Replace picture ${sprite}`, { [overrideTexture(id)]: toBase64(dds) });
      setMsg(`${sprite} replaced (${w}×${h}).`);
    } catch (e) { setMsg(String(e instanceof Error ? e.message : e)); }
  };

  // ---- loading screens
  const addLoading = async (f: File | undefined) => {
    if (!f || !editable) return;
    try {
      const img = await loadPicture(f);
      let id = slug(f.name.replace(/\.[^.]+$/, ""));
      while (g.loading.some((l) => l.id === id)) id += "_2";
      const dds = encodeDds({ ...LOADING_SIZE, rgba: pictureRgba(img, LOADING_SIZE.width, LOADING_SIZE.height) });
      commit({ ...g, loading: [...g.loading, { id, tip: "" }] }, "Add loading screen", { [loadingTexture(id)]: toBase64(dds) });
    } catch (e) { setMsg(String(e instanceof Error ? e.message : e)); }
  };
  const loadingUrl = (id: string) => { const b = p.current(loadingTexture(id)); return b ? `data:application/octet-stream;base64,${b}` : null; };

  // ---- sounds
  const [busy, setBusy] = useState(false);
  const addSound = async (f: File | undefined) => {
    if (!f || !editable) return;
    setBusy(true);
    try {
      let id = slug(f.name.replace(/\.[^.]+$/, ""));
      while (g.sounds.some((s) => s.id === id)) id += "_2";
      let bytes: Uint8Array, name: string;
      if (/\.wav$/i.test(f.name)) { bytes = new Uint8Array(await f.arrayBuffer()); name = `kw_${id}.wav`; }
      else { bytes = (await toOgg(f)).bytes; name = `kw_${id}.ogg`; }
      commit({ ...g, sounds: [...g.sounds, { id, file: name, volume: 0.8, replaces: "" }] }, "Add sound effect", { [soundPath(name)]: toBase64(bytes) });
    } catch (e) { setMsg(String(e instanceof Error ? e.message : e)); } finally { setBusy(false); }
  };
  const play = (rel: string) => { const b = p.current(rel); if (b) void new Audio(`data:${mime(rel)};base64,${b}`).play(); };
  const upSound = (i: number, patch: Partial<GuiProject["sounds"][number]>) => commit({ ...g, sounds: g.sounds.map((s, j) => (j === i ? { ...s, ...patch } : s)) }, "Change sound effect");

  // ---- menu music
  const [progress, setProgress] = useState(0);
  const addMenu = async (f: File | undefined) => {
    if (!f || !editable) return;
    setBusy(true);
    try {
      const r = await toOgg(f, setProgress);
      const name = `kw_main_menu_theme.ogg`;
      commit({ ...g, menu: { file: name, title: f.name.replace(/\.[^.]+$/, ""), volume: 1 } }, "Main menu theme", { [menuPath(name)]: toBase64(r.bytes) });
    } catch (e) { setMsg(String(e instanceof Error ? e.message : e)); } finally { setBusy(false); setProgress(0); }
  };

  const fileIn = useRef<HTMLInputElement>(null);
  return (
    <div className="page wide">
      <div className="eyebrow">Look and sound</div>
      <h2>Menus, loading screens &amp; sounds</h2>
      <p className="lead">Swap any picture of the game's interface for your own, add loading screens, change button sounds and set your own main menu music. Pictures and sounds are converted for you.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="card">
        <div className="tabs">{TABS.map(([id, l]) => <button key={id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{l}</button>)}</div>

        {tab === "pictures" && (
          <>
            <div className="row">
              <select className="input" style={{ width: "auto" }} value={file} onChange={(e) => { setFile(e.target.value); setPick(null); }}>
                {(gfxFiles.length ? gfxFiles : [file]).map((f) => <option key={f} value={f}>{f.replace("interface/", "")}</option>)}
              </select>
              <input className="input" placeholder="Search pictures…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="pillrow" style={{ margin: "8px 0" }}>{QUICK.map((w) => <button key={w} className="pill selectable" onClick={() => setQ(w)}>{w}</button>)}</div>
            <div className="icongrid">
              {names.map((n) => (
                <button key={n} className={`iconcell ${pick === n ? "on" : ""}`} title={n} onClick={() => setPick(n)}>
                  {thumbs.get(n) ? <img src={thumbs.get(n)} alt={n} style={{ maxWidth: 110, maxHeight: 70 }} /> : <span className="muted">…</span>}
                  <span>{n.replace(/^GFX_/, "")}</span>
                </button>
              ))}
              {!names.length && <div className="muted" style={{ padding: 12 }}>Nothing matches. Try another file from the list.</div>}
            </div>
            {pick && (
              <div className="card" style={{ marginTop: 10 }}>
                <b>{pick}</b> <span className="muted mono">{sprites.get(pick)?.texture}</span>
                <div className="row" style={{ marginTop: 8 }}>
                  {thumbs.get(pick) && <img src={thumbs.get(pick)} alt="" style={{ maxHeight: 90, maxWidth: 260, border: "1px solid var(--kw-line-strong)" }} />}
                  <label className="btn primary sm" style={{ cursor: "pointer" }}><Upload size={13} /> Replace with my picture<input type="file" accept="image/*" hidden disabled={!editable} onChange={(e) => void replacePicture(pick, e.target.files?.[0])} /></label>
                </div>
              </div>
            )}
            <div className="eyebrow">Replaced by you ({g.pictures.length})</div>
            <div className="icongrid">
              {g.pictures.map((x) => (
                <div key={x.sprite} className="iconcell">
                  {thumbs.get(x.sprite) && <img src={thumbs.get(x.sprite)} alt="" style={{ maxWidth: 110, maxHeight: 70 }} />}
                  <span>{x.sprite.replace(/^GFX_/, "")}</span>
                  <button className="btn sm ghost" onClick={() => commit({ ...g, pictures: g.pictures.filter((y) => y.sprite !== x.sprite) }, `Restore ${x.sprite}`, { [overrideTexture(x.id)]: null })}><Trash2 size={12} /> Restore</button>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "loading" && (
          <>
            <label className="btn primary sm" style={{ cursor: "pointer" }}><ImagePlus size={13} /> Add a loading screen<input type="file" accept="image/*" hidden disabled={!editable} onChange={(e) => void addLoading(e.target.files?.[0])} /></label>
            <span className="muted" style={{ marginLeft: 8 }}>Any picture; it is cropped to 1920×1080.</span>
            <div className="loadgrid">
              {g.loading.map((l) => (
                <div key={l.id} className="card">
                  <div className="loadthumb">{loadingUrl(l.id) ? <span className="muted">1920×1080 image saved</span> : <ImagePlus size={20} />}</div>
                  <input className="input" placeholder="Tip shown while loading" value={tipOf(l.id)} onChange={(e) => commit({ ...g, loading: g.loading.map((x) => (x.id === l.id ? { ...x, tip: e.target.value } : x)) }, "Loading screen tip")} />
                  <button className="btn sm ghost" onClick={() => commit({ ...g, loading: g.loading.filter((x) => x.id !== l.id) }, "Remove loading screen", { [loadingTexture(l.id)]: null })}><Trash2 size={12} /> Remove</button>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "sounds" && (
          <>
            <label className="btn primary sm" style={{ cursor: "pointer" }}><Volume2 size={13} /> Add a sound<input type="file" accept="audio/*" hidden disabled={!editable || busy} onChange={(e) => void addSound(e.target.files?.[0])} /></label>
            <span className="muted" style={{ marginLeft: 8 }}>{busy ? "Converting…" : "wav stays as it is, other formats become ogg."}</span>
            {g.sounds.map((s, i) => (
              <div key={s.id} className="row" style={{ marginTop: 8 }}>
                <button className="iconbtn" onClick={() => play(soundPath(s.file))}><Play size={14} /></button>
                <span className="mono" style={{ width: 160 }}>{s.file}</span>
                <span className="muted">replaces</span>
                <input className="input" style={{ width: 170 }} list="kw-sfx" placeholder="(new sound)" value={s.replaces} onChange={(e) => upSound(i, { replaces: e.target.value.trim() })} />
                <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => upSound(i, { volume: Number(e.target.value) })} />
                <button className="iconbtn" onClick={() => commit({ ...g, sounds: g.sounds.filter((_, j) => j !== i) }, "Remove sound", { [soundPath(s.file)]: null })}><Trash2 size={13} /></button>
              </div>
            ))}
            <datalist id="kw-sfx">{SOUND_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
            <p className="muted" style={{ fontSize: 12 }}>To change a button click, type the name of the game's sound it replaces. Left empty, the sound is added under its own name for your menus to use.</p>
          </>
        )}

        {tab === "menu" && (
          <>
            <label className="btn primary sm" style={{ cursor: "pointer" }}><Music2 size={13} /> {g.menu ? "Change the theme" : "Choose a theme song"}<input ref={fileIn} type="file" accept="audio/*" hidden disabled={!editable || busy} onChange={(e) => void addMenu(e.target.files?.[0])} /></label>
            {busy && <span className="muted" style={{ marginLeft: 8 }}>Converting… {Math.round(progress * 100)}%</span>}
            {g.menu && (
              <div className="row" style={{ marginTop: 10 }}>
                <button className="iconbtn" onClick={() => play(menuPath(g.menu!.file))}><Play size={14} /></button>
                <b>{g.menu.title}</b>
                <input type="range" min={0} max={1} step={0.05} value={g.menu.volume} onChange={(e) => commit({ ...g, menu: { ...g.menu!, volume: Number(e.target.value) } }, "Menu theme volume")} />
                <button className="btn sm ghost" onClick={() => commit({ ...g, menu: null }, "Remove menu theme", { [menuPath(g.menu!.file)]: null })}><Trash2 size={12} /> Remove</button>
              </div>
            )}
            <p className="muted" style={{ fontSize: 12 }}>Plays on the title screen instead of the game's own theme.</p>
          </>
        )}
        {msg && <div className="muted" style={{ marginTop: 8 }}>{msg}</div>}
      </div>
    </div>
  );
}
