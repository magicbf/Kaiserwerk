// Country extras: a different name and flag for each government, and cosmetic tags
// (a new name and flag a country takes on when an effect says so).
import { Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { COSMETIC_FILE, EXTRAS_FILE, EXTRAS_LOC, cosmeticId, extrasFiles, flagName, parseExtras, type Extras, type FlagSpec } from "../../shared/countryExtras";
import { FLAG_DESIGNS, FLAG_SIZES, encodeTga, flagFiles, renderFlag, toBase64, type FlagDesign, type RGB } from "../../shared/flag";
import { loadPicture, pictureRgba } from "../lib/iconArt";
import { useIdeologies } from "../lib/ideologies";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";

const toHex = (c: RGB) => "#" + c.map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, "0")).join("");
const fromHex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
type Files = Record<string, string>;
const DEFAULT_COLORS: RGB[] = [[190, 30, 45], [250, 250, 250], [20, 20, 20]];


/** The flag controls for one flag file name. */
function FlagBox({ name, spec, onChange }: { name: string; spec: FlagSpec; onChange: (s: FlagSpec, files: Files) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [pic, setPic] = useState<HTMLImageElement | null>(null);
  const design: FlagDesign = spec?.kind === "design" ? spec.design : "horizontal3";
  const colors = spec?.kind === "design" ? spec.colors : DEFAULT_COLORS;
  const n = FLAG_DESIGNS.find((d) => d.id === design)!.colors;
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    c.width = 82; c.height = 52;
    const px = pic ? pictureRgba(pic, 82, 52) : spec ? renderFlag(design, colors.slice(0, n), 82, 52) : new Uint8ClampedArray(82 * 52 * 4).fill(40);
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(px), 82, 52), 0, 0);
  }, [pic, design, colors, n, spec]);
  const make = (d: FlagDesign, cols: RGB[]) => { setPic(null); onChange({ kind: "design", design: d, colors: cols }, flagFiles(name, d, cols.slice(0, FLAG_DESIGNS.find((x) => x.id === d)!.colors))); };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    const img = await loadPicture(f);
    setPic(img);
    const files: Files = {};
    for (const s of FLAG_SIZES) files[`${s.dir}/${name}.tga`] = toBase64(encodeTga(new Uint8ClampedArray(pictureRgba(img, s.w, s.h)), s.w, s.h));
    onChange({ kind: "picture" }, files);
  };
  return (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <canvas ref={cv} style={{ width: 164, height: 104, border: "1px solid var(--kw-line-strong)", imageRendering: "pixelated" }} />
      <div style={{ display: "grid", gap: 6 }}>
        <select className="input" style={{ width: "auto" }} value={spec?.kind === "design" ? design : ""} onChange={(e) => e.target.value && make(e.target.value as FlagDesign, colors)}>
          <option value="">{spec?.kind === "picture" ? "Your picture" : "Choose a design…"}</option>
          {FLAG_DESIGNS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
        {spec?.kind === "design" && <div className="row">{colors.slice(0, n).map((c, i) => <input key={i} type="color" value={toHex(c)} onChange={(e) => make(design, colors.map((x, j) => (j === i ? fromHex(e.target.value) : x)))} />)}</div>}
        <label className="btn sm" style={{ cursor: "pointer" }}><Upload size={12} /> Use my picture<input type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files?.[0])} /></label>
      </div>
    </div>
  );
}

export function CountryExtrasModule() {
  const { loadMap, map } = useApp();
  const p = useProject();
  const world = useWorld();
  const ideo = useIdeologies();
  useEffect(() => { if (!map) loadMap(); }, [map, loadMap]);
  const editable = !!p.mod;
  const text = p.current(EXTRAS_FILE);
  const saved = useMemo(() => parseExtras(text), [text]);
  const [e, setE] = useState<Extras>(saved);
  const [flags, setFlags] = useState<Record<string, Files>>({});
  const [tab, setTab] = useState<"gov" | "cosmetic">("gov");
  const [tag, setTag] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setE(saved), [saved]);
  const dirty = JSON.stringify(e) !== JSON.stringify(saved) || Object.keys(flags).length > 0;
  const cname = world?.countries.find((c) => c.tag === tag)?.name;

  const save = async () => {
    if (!editable) return;
    let vanilla = p.current(COSMETIC_FILE);
    if (vanilla === null) vanilla = await p.effective(COSMETIC_FILE).catch(() => "");
    const files: Record<string, string | null> = { ...extrasFiles(e, vanilla, p.current(EXTRAS_LOC) ?? "") };
    for (const f of Object.values(flags)) Object.assign(files, f);
    p.apply("Change country extras", files);
    setFlags({});
    setMsg("Saved in your mod.");
  };
  const govs = e.governments.filter((g) => g.tag === tag);
  const setGov = (i: number, patch: Partial<Extras["governments"][number]>) => setE((x) => ({ ...x, governments: x.governments.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const setCos = (i: number, patch: Partial<Extras["cosmetic"][number]>) => setE((x) => ({ ...x, cosmetic: x.cosmetic.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));

  return (
    <div className="page wide">
      <div className="eyebrow">Countries</div>
      <h2>Names &amp; flags</h2>
      <p className="lead">Give a country a different name and flag for each government, or make a cosmetic tag: a new name and flag it takes on when an event, focus or decision says so.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="card">
        <div className="tabs">
          <button className={tab === "gov" ? "on" : ""} onClick={() => setTab("gov")}>By government</button>
          <button className={tab === "cosmetic" ? "on" : ""} onClick={() => setTab("cosmetic")}>Cosmetic tags <span className="muted">{e.cosmetic.length}</span></button>
        </div>

        {tab === "gov" && (
          <>
            <div className="row">
              <span className="muted">Country</span>
              <input className="input" style={{ width: 90 }} list="kw-tags" maxLength={3} value={tag} placeholder="GER" onChange={(ev) => setTag(ev.target.value.toUpperCase())} />
              <b>{cname ?? ""}</b>
              {tag && cname && (
                <select className="input" style={{ width: "auto" }} value="" onChange={(ev) => ev.target.value && setE((x) => ({ ...x, governments: [...x.governments, { tag, ideology: ev.target.value, name: cname, adjective: "", flag: null }] }))}>
                  <option value="">Add a government…</option>
                  {ideo.groupIds.filter((g) => !govs.some((x) => x.ideology === g)).map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              )}
            </div>
            {tag && govs.length === 0 && <p className="muted">Nothing set for {cname ?? tag}. Add a government to give it its own name and flag.</p>}
            {e.governments.map((g, i) => g.tag !== tag ? null : (
              <div key={`${g.tag}${g.ideology}`} className="evopt">
                <div className="row between"><b>When {g.ideology}</b><button className="iconbtn" onClick={() => setE((x) => ({ ...x, governments: x.governments.filter((_, j) => j !== i) }))}><Trash2 size={13} /></button></div>
                <div className="row"><input className="input" value={g.name} placeholder="Country name" onChange={(ev) => setGov(i, { name: ev.target.value })} /><input className="input" value={g.adjective} placeholder="Adjective (German)" onChange={(ev) => setGov(i, { adjective: ev.target.value })} /></div>
                <FlagBox name={flagName(g.tag, g.ideology)} spec={g.flag} onChange={(s, f) => { setGov(i, { flag: s }); setFlags((x) => ({ ...x, [flagName(g.tag, g.ideology)]: f })); }} />
              </div>
            ))}
          </>
        )}

        {tab === "cosmetic" && (
          <>
            {e.cosmetic.map((c, i) => (
              <div key={c.id} className="evopt">
                <div className="row between"><b className="mono">{c.id}</b><button className="iconbtn" onClick={() => setE((x) => ({ ...x, cosmetic: x.cosmetic.filter((_, j) => j !== i) }))}><Trash2 size={13} /></button></div>
                <div className="row"><input className="input" value={c.name} placeholder="Name" onChange={(ev) => setCos(i, { name: ev.target.value })} /><input className="input" value={c.adjective} placeholder="Adjective" onChange={(ev) => setCos(i, { adjective: ev.target.value })} /><span className="muted">Map colour</span><input type="color" value={toHex(c.color)} onChange={(ev) => setCos(i, { color: fromHex(ev.target.value) })} /></div>
                <FlagBox name={c.id} spec={c.flag} onChange={(s, f) => { setCos(i, { flag: s }); setFlags((x) => ({ ...x, [c.id]: f })); }} />
                <p className="muted" style={{ fontSize: 12 }}>Use it with the effect <b>Change the country's name and flag</b> and pick <span className="mono">{c.id}</span>.</p>
              </div>
            ))}
            <button className="btn sm" disabled={!editable} onClick={() => setE((x) => { let n = x.cosmetic.length + 1; let id = cosmeticId(`tag ${n}`); while (x.cosmetic.some((c) => c.id === id)) id = cosmeticId(`tag ${++n}`); return { ...x, cosmetic: [...x.cosmetic, { id, name: "", adjective: "", color: [150, 40, 40], flag: null }] }; })}><Plus size={13} /> New cosmetic tag</button>
          </>
        )}

        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" disabled={!editable || !dirty || e.cosmetic.some((c) => !c.name.trim()) || e.governments.some((g) => !g.name.trim())} onClick={() => void save()}>Save</button>
          {dirty && <span className="muted">Unsaved changes</span>}
          {msg && !dirty && <span className="muted">{msg}</span>}
        </div>
      </div>
      <datalist id="kw-tags">{(world?.countries ?? []).map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
    </div>
  );
}
