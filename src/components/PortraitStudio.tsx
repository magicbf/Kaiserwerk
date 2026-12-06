// Portrait studio: build a leader's face from parts, with dice and locks per category, a photo option and the
// large and small results side by side. "Use this portrait" returns the .dds files, sprites and the settings.
import { Dices, Lock, LockOpen, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { addSpriteDef, encodeDds } from "../../shared/dds";
import { toBase64 } from "../../shared/flag";
import { CATEGORIES, EYEC, HAIRC, PORTRAIT_SIZES, SKIN, defaultSpec, downsample, randomise, renderPortrait, type PortraitSpec } from "../lib/portrait";
import { useProject } from "../lib/project";
import type { PickResult } from "./IconPicker";

const GFX = "interface/kaiserwerk_portraits.gfx";
const DIR = "gfx/leaders/KW/";
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "person";

function Swatches({ list, value, onPick }: { list: { name: string; c: string }[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {list.map((s) => (
        <button key={s.c + s.name} title={s.name} className={`sw ${s.c === value ? "on" : ""}`} style={{ background: s.c }} onClick={() => onPick(s.c)} />
      ))}
    </div>
  );
}

export function PortraitStudio({ name, initial, onPick, onClose }: { name: string; initial?: PortraitSpec; onPick: (r: PickResult) => void; onClose: () => void }) {
  const p = useProject();
  const [spec, setSpec] = useState<PortraitSpec>(() => initial ?? randomise(defaultSpec(), new Set(), "realistic", 7));
  const [locked, setLocked] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<"realistic" | "anything">("realistic");
  const [nm, setNm] = useState(name || "person");
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState("Face");
  const big = useRef<HTMLCanvasElement>(null);
  const small = useRef<HTMLCanvasElement>(null);
  const master = useRef<HTMLCanvasElement | null>(null);
  const key = useMemo(() => JSON.stringify(spec), [spec]);

  useEffect(() => {
    const t = window.setTimeout(async () => {
      try {
        const m = master.current ?? (master.current = document.createElement("canvas"));
        await renderPortrait(m, spec, 4);
        const L = downsample(m, PORTRAIT_SIZES.large.w, PORTRAIT_SIZES.large.h, 0.2);
        const S = downsample(m, PORTRAIT_SIZES.small.w, PORTRAIT_SIZES.small.h, 0.45);
        for (const [cv, im] of [[big.current, L], [small.current, S]] as const) {
          if (!cv) continue;
          cv.width = im.width;
          cv.height = im.height;
          cv.getContext("2d")!.putImageData(new ImageData(im.rgba as unknown as Uint8ClampedArray<ArrayBuffer>, im.width, im.height), 0, 0);
        }
        setErr(null);
      } catch (e) {
        setErr(String(e instanceof Error ? e.message : e));
      }
    }, 60);
    return () => window.clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string, i: number) => setSpec((s) => ({ ...s, pick: { ...s.pick, [id]: i } }));
  const toggle = (id: string) => setLocked((l) => { const n = new Set(l); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const dice = (id: string) => setSpec((s) => {
    const c = CATEGORIES.find((x) => x.id === id)!;
    return { ...s, pick: { ...s.pick, [id]: Math.floor(Math.random() * c.names.length) } };
  });
  const all = () => setSpec((s) => randomise(s, locked, mode));

  // The photo is kept in the settings so the face can be reopened, so shrink it first (700 px, JPEG).
  const onPhoto = (f: File | undefined) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 700 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      setSpec((sp) => ({ ...sp, photo: c.toDataURL("image/jpeg", 0.85) }));
    };
    img.onerror = () => { URL.revokeObjectURL(url); setErr("The photo could not be read"); };
    img.src = url;
  };

  const use = () => {
    const base = `GFX_portrait_kw_${slug(nm)}`;
    const L = downsample(master.current!, PORTRAIT_SIZES.large.w, PORTRAIT_SIZES.large.h, 0.2);
    const S = downsample(master.current!, PORTRAIT_SIZES.small.w, PORTRAIT_SIZES.small.h, 0.45);
    const lt = `${DIR}${base.replace(/^GFX_/, "")}.dds`, st = `${DIR}${base.replace(/^GFX_/, "")}_small.dds`;
    let gfx = addSpriteDef(p.current(GFX) ?? "", base, lt);
    gfx = addSpriteDef(gfx, `${base}_small`, st);
    onPick({
      name: base,
      files: {
        [lt]: toBase64(encodeDds(L)),
        [st]: toBase64(encodeDds(S)),
        [GFX]: gfx,
        // the settings, so the face can be opened and changed later; the game ignores this file
        [`${DIR}${base.replace(/^GFX_/, "")}.kwportrait.json`]: JSON.stringify(spec),
      },
    });
  };

  const groups = ["Face", "Hair", "Clothes", "Picture"] as const;
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal studio">
        <div className="modal-head">
          <h3>Portrait studio</h3>
          <button className="iconbtn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="studio-body">
          <div className="studio-preview">
            <canvas ref={big} className="art-canvas" style={{ width: 234, height: 315 }} />
            <div className="studio-small">
              <canvas ref={small} className="art-canvas" style={{ width: 102, height: 153 }} />
              <div className="muted" style={{ fontSize: 11 }}>Small, as the game shows it<br />156×210 and 34×51</div>
            </div>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <button className="btn primary sm" onClick={all}><Dices size={13} /> Randomise unlocked</button>
              <select className="input" style={{ width: "auto" }} value={mode} onChange={(e) => setMode(e.target.value as "realistic" | "anything")}>
                <option value="realistic">Realistic colours</option>
                <option value="anything">Anything goes</option>
              </select>
            </div>
            <label className="btn sm" style={{ cursor: "pointer", display: "inline-flex", gap: 6 }}>
              <Upload size={13} /> {spec.photo ? "Change photo" : "Use my own photo"}
              <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
            </label>
            {spec.photo && <button className="btn sm ghost" onClick={() => setSpec((s) => ({ ...s, photo: null }))}>Back to drawn face</button>}
            <div className="muted" style={{ fontSize: 11 }}>The photo stays on this computer and gets the same painted look. Only use photos you have the right to use.</div>
            {err && <div className="bad" style={{ fontSize: 12 }}>{err}</div>}
          </div>

          <div className="studio-controls">
            <div className="tabs">
              {groups.map((g) => <button key={g} className={tab === g ? "on" : ""} onClick={() => setTab(g)}>{g}</button>)}
            </div>
            <div className="studio-scroll">
              {tab === "Face" && (
                <>
                  <div className="catrow"><b>Skin colour</b>
                    <button className="iconbtn" onClick={() => toggle("skin")}>{locked.has("skin") ? <Lock size={13} /> : <LockOpen size={13} />}</button>
                    <input type="color" value={spec.skin.startsWith("#") ? spec.skin : "#d9a88a"} onChange={(e) => setSpec({ ...spec, skin: e.target.value })} />
                  </div>
                  <Swatches list={SKIN} value={spec.skin} onPick={(c) => setSpec({ ...spec, skin: c })} />
                  <div className="catrow"><b>Age</b><input type="range" min={20} max={85} value={spec.age} onChange={(e) => setSpec({ ...spec, age: Number(e.target.value) })} /><span className="muted">{spec.age}</span>
                    <button className="iconbtn" onClick={() => toggle("age")}>{locked.has("age") ? <Lock size={13} /> : <LockOpen size={13} />}</button></div>
                  <div className="catrow"><b>Eye colour</b>
                    <button className="iconbtn" onClick={() => toggle("eyecolor")}>{locked.has("eyecolor") ? <Lock size={13} /> : <LockOpen size={13} />}</button>
                    <input type="color" value={spec.eyes} onChange={(e) => setSpec({ ...spec, eyes: e.target.value })} />
                  </div>
                  <Swatches list={EYEC} value={spec.eyes} onPick={(c) => setSpec({ ...spec, eyes: c })} />
                </>
              )}
              {tab === "Hair" && (
                <>
                  <div className="catrow"><b>Hair colour</b>
                    <button className="iconbtn" onClick={() => toggle("haircolor")}>{locked.has("haircolor") ? <Lock size={13} /> : <LockOpen size={13} />}</button>
                    <input type="color" value={spec.hair} onChange={(e) => setSpec({ ...spec, hair: e.target.value })} />
                  </div>
                  <Swatches list={HAIRC} value={spec.hair} onPick={(c) => setSpec({ ...spec, hair: c })} />
                </>
              )}
              {CATEGORIES.filter((c) => c.group === tab).map((c) => (
                <div key={c.id} className="catrow">
                  <b>{c.label} <span className="muted">({c.names.length})</span></b>
                  <select className="input" value={spec.pick[c.id]} onChange={(e) => pick(c.id, Number(e.target.value))}>
                    {c.names.map((n, i) => <option key={i} value={i}>{n}</option>)}
                  </select>
                  <button className="iconbtn" title="Previous" onClick={() => pick(c.id, (spec.pick[c.id] + c.names.length - 1) % c.names.length)}>‹</button>
                  <button className="iconbtn" title="Next" onClick={() => pick(c.id, (spec.pick[c.id] + 1) % c.names.length)}>›</button>
                  <button className="iconbtn" title="Random" onClick={() => dice(c.id)}><Dices size={13} /></button>
                  <button className="iconbtn" title={locked.has(c.id) ? "Locked" : "Lock"} onClick={() => toggle(c.id)}>{locked.has(c.id) ? <Lock size={13} /> : <LockOpen size={13} />}</button>
                </div>
              ))}
              {tab === "Picture" && (
                <div className="catrow"><b>Painted look</b>
                  <select className="input" value={spec.filter} onChange={(e) => setSpec({ ...spec, filter: e.target.value as PortraitSpec["filter"] })}>
                    <option value="painted">Painted</option><option value="realistic">Realistic</option><option value="poster">Poster</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <label style={{ flexDirection: "row", display: "flex", gap: 6, alignItems: "center" }}>Name <input className="input" value={nm} onChange={(e) => setNm(e.target.value)} style={{ width: 180 }} /></label>
          <span className="muted" style={{ fontSize: 11 }}>Saved into your mod only. {CATEGORIES.reduce((n, c) => n + c.names.length, 0) + SKIN.length + HAIRC.length + EYEC.length} choices.</span>
          <button className="btn primary" disabled={!nm.trim()} onClick={use}>Use this portrait</button>
        </div>
      </div>
    </div>
  );
}
