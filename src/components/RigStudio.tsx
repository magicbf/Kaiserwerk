// Moving models: put a model on a game unit's skeleton, check the weights, watch it play the game's animations, add it to the mod.
import { Eraser, Paintbrush, Play, Pause, Undo2, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { encodeDds } from "../../shared/dds";
import { setValue } from "../../shared/edit";
import { toBase64 } from "../../shared/flag";
import { cloneEntity, meshDefText } from "../../shared/donors";
import { writeMesh } from "../../shared/pdxmesh";
import { adjacency, buildRiggedMesh, emptySkin, fitTransform, paintBone, rigidSkin, smoothSkin, transferSkin, type Skin } from "../../shared/rigging";
import { entityName, meshName } from "../../shared/staticmesh";
import type { Anim } from "../../shared/rig";
import { api } from "../lib/api";
import { loadAnimation, loadDonorMesh, loadDonors, type Donor, type DonorData } from "../lib/donors";
import { slug, type Loaded } from "../lib/model3d";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { RigViewer } from "./RigViewer";

const UNIT_FILE = "common/units/kaiserwerk_units.txt";
const DIR = "gfx/models/kaiserwerk/";
const CATS = ["Soldiers", "Tanks", "Trucks and cars", "Artillery", "Ships", "Planes", "Helicopters", "Other"];

const cloneSkin = (s: Skin): Skin => ({ ix: s.ix.slice(), w: s.w.slice() });
const depthOf = (bones: DonorData["skeleton"]["bones"], i: number) => { let d = 0, p = bones[i].parent; while (p >= 0 && d < 20) { d++; p = bones.find((b) => b.index === p)?.parent ?? -1; } return d; };

function guessBone(part: string, d: DonorData): number {
  const n = part.toLowerCase().replace(/[^a-z0-9]/g, "");
  let best = -1, len = 2;
  d.skeleton.bones.forEach((b, i) => {
    const bn = b.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (bn.length > len && (n.includes(bn) || bn.includes(n)) && bn.length > len) { best = i; len = bn.length; }
  });
  if (best >= 0) return d.skeleton.bones[best].index;
  const root = d.skeleton.bones.find((b) => b.parent < 0);
  return root?.index ?? 0;
}

export function RigStudio({ model, name }: { model: Loaded; name: string }) {
  const { settings } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [donors, setDonors] = useState<Donor[] | null>(null);
  const [animFiles, setAnimFiles] = useState<Map<string, string>>(new Map());
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [cat, setCat] = useState("Soldiers");
  const [q, setQ] = useState("");
  const [donor, setDonor] = useState<Donor | null>(null);
  const [data, setData] = useState<DonorData | null>(null);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(1);
  const [yaw, setYaw] = useState(0);
  const [off, setOff] = useState<[number, number, number]>([0, 0, 0]);
  const [skin, setSkinState] = useState<Skin | null>(null);
  const [history, setHistory] = useState<Skin[]>([]);
  const [bone, setBone] = useState<number | null>(null);
  const [heat, setHeat] = useState(true);
  const [showBones, setShowBones] = useState(true);
  const [ghost, setGhost] = useState(true);
  const [paint, setPaint] = useState(false);
  const [radius, setRadius] = useState(0.5);
  const [strength, setStrength] = useState(0.5);
  const [animId, setAnimId] = useState("");
  const [anim, setAnim] = useState<Anim | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [partBones, setPartBones] = useState<number[]>([]);
  const [useAs, setUseAs] = useState("prop");
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const skinRef = useRef<Skin | null>(null);
  const snapAt = useRef(0);
  const mine = useMemo(() => [...(p.current(UNIT_FILE) ?? "").matchAll(/^\s{1,}([A-Za-z0-9_]+)\s*=\s*\{/gm)].map((m) => m[1]).filter((x) => !["sub_units", "type", "sprite", "group", "categories", "need", "priority"].includes(x)), [p]);

  useEffect(() => {
    if (!game) return;
    let live = true;
    loadDonors(game).then((d) => { if (live) { setDonors(d.donors); setAnimFiles(d.animFiles); } }, (e) => live && setLoadErr(String(e)));
    return () => { live = false; };
  }, [game]);

  const setSkin = (s: Skin | null, snapshot = true) => {
    if (snapshot && skinRef.current) setHistory((h) => [...h.slice(-19), cloneSkin(skinRef.current!)]);
    skinRef.current = s;
    setSkinState(s);
  };

  // turned and scaled model, standing where the donor stands
  const fitted = useMemo(() => {
    const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180);
    const g = model.geo;
    const pos: number[] = [], nor: number[] = [];
    for (let i = 0; i < g.positions.length; i += 3) {
      const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2];
      pos.push((x * c + z * s) * scale + off[0], y * scale + off[1], (-x * s + z * c) * scale + off[2]);
      const nx = g.normals[i], nz = g.normals[i + 2];
      nor.push(nx * c + nz * s, g.normals[i + 1], -nx * s + nz * c);
    }
    return { positions: pos, normals: nor };
  }, [model, scale, yaw, off]);

  const turned = (a: number) => {
    const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
    const out: number[] = [];
    for (let i = 0; i < model.geo.positions.length; i += 3) out.push(model.geo.positions[i] * c + model.geo.positions[i + 2] * s, model.geo.positions[i + 1], -model.geo.positions[i] * s + model.geo.positions[i + 2] * c);
    return out;
  };

  const autoFit = (d: DonorData, c: string, a = yaw) => {
    const t = fitTransform(turned(a), d.positions, c === "Soldiers");
    setScale(t.scale);
    setOff(t.offset);
  };

  const pick = async (d: Donor) => {
    if (!game) return;
    setBusy(true);
    setErr(null);
    try {
      const dd = await loadDonorMesh(game, d.def.file);
      setDonor(d);
      setData(dd);
      setSkin(emptySkin(model.geo.positions.length / 3), false);
      setHistory([]);
      setBone(dd.skeleton.bones[0]?.index ?? 0);
      setPartBones(model.parts.map((x) => guessBone(x.name, dd)));
      autoFit(dd, d.category);
      const first = d.def.animations.find((a) => /walk|move|march|run|drive|idle/i.test(a.id)) ?? d.def.animations[0];
      setAnimId(first?.id ?? "");
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!game || !donor) { setAnim(null); return; }
    const a = donor.def.animations.find((x) => x.id === animId);
    const path = a && animFiles.get(a.type);
    if (!path) { setAnim(null); return; }
    let live = true;
    loadAnimation(game, path).then((r) => live && setAnim(r), () => live && setAnim(null));
    return () => { live = false; };
  }, [animId, donor, game, animFiles]);

  // a new model starts over
  useEffect(() => { setDonor(null); setData(null); setSkin(null, false); setHistory([]); setNote(null); }, [model]);

  const shown = useMemo(() => (donors ?? []).filter((d) => d.category === cat && (!q || d.def.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.def.animations.length - a.def.animations.length), [donors, cat, q]);
  const counts = useMemo(() => { const m = new Map<string, number>(); (donors ?? []).forEach((d) => m.set(d.category, (m.get(d.category) ?? 0) + 1)); return m; }, [donors]);
  const ghostData = useMemo(() => (data ? { positions: data.positions, indices: data.indices } : null), [data]);
  const nv = model.geo.positions.length / 3;

  const copyFromDonor = () => {
    if (!data) return;
    setSkin(transferSkin(fitted.positions, data.positions, data.skin) as Skin);
  };
  const byParts = () => {
    const vb = new Array(nv).fill(0);
    model.parts.forEach((pt, i) => { for (let v = pt.start; v < pt.start + pt.count; v++) vb[v] = partBones[i] ?? 0; });
    setSkin(rigidSkin(vb));
  };
  const smooth = () => { if (skin) { const s = cloneSkin(skin); smoothSkin(s, adjacency(nv, model.geo.indices), 2); setSkin(s); } };
  const undo = () => { const h = history[history.length - 1]; if (!h) return; setHistory(history.slice(0, -1)); skinRef.current = h; setSkinState(h); };
  const onPaint = (vs: number[], ws: number[]) => {
    if (!skinRef.current || bone === null) return;
    const now = performance.now();
    const snap = now - snapAt.current > 600;
    snapAt.current = now;
    const s = cloneSkin(skinRef.current);
    paintBone(s, vs, bone, strength, ws);
    setSkin(s, snap);
  };

  const install = async () => {
    if (!game || !p.mod || !data || !donor || !skin) return;
    setErr(null);
    try {
      const id = "kw_" + slug(name).replace(/^kw_/, "");
      const files: Record<string, string> = {};
      let img = model.image;
      if (!img) {
        const d = new Uint8ClampedArray(8 * 8 * 4).fill(190);
        for (let i = 3; i < d.length; i += 4) d[i] = 255;
        img = new ImageData(d, 8, 8);
      }
      const rgba = new Uint8Array(img.data.length);
      rgba.set(img.data);
      for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
      files[`${DIR}${id}_diffuse.dds`] = toBase64(encodeDds({ width: img.width, height: img.height, rgba } as never));
      files[`${DIR}nospec.dds`] = toBase64(await api.gameReadBinary(game, "gfx/models/nospec.dds"));
      const mesh = buildRiggedMesh(id, data.file, { positions: fitted.positions, normals: fitted.normals, uvs: model.geo.uvs, indices: model.geo.indices }, skin, { diffuse: `${id}_diffuse.dds`, normal: "nospec.dds", spec: "nospec.dds" });
      files[`${DIR}${id}.mesh`] = toBase64(writeMesh(mesh));
      files[`gfx/entities/kaiserwerk_${id}.gfx`] = meshDefText(meshName(id), `${DIR}${id}.mesh`, donor.def.animations);
      files[`gfx/entities/kaiserwerk_${id}.asset`] = "# Written by Kaiserwerk, based on " + donor.entity.name + "\n" + cloneEntity(donor.entity, entityName(id), meshName(id));
      let label = `Moving model ${name}`;
      if (useAs !== "prop") {
        files[UNIT_FILE] = setValue(p.current(UNIT_FILE) ?? "", ["sub_units", useAs, "sprite"], id);
        label += ` for ${useAs}`;
      }
      p.apply(label, files);
      setNote(`Added. It plays the animations of ${donor.def.name}. The game looks for the entity ${entityName(id)}${useAs !== "prop" ? `, and ${useAs} now uses it` : ""}. I could not run this in HOI4, so if it looks wrong in the game, the bone weights or the donor are the first things to change here.`);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  };

  const bones = data?.skeleton.bones ?? [];
  const weighted = skin && bone !== null ? Array.from({ length: nv }, (_, v) => { let w = 0; for (let k = 0; k < 4; k++) if (skin.ix[4 * v + k] === bone) w += skin.w[4 * v + k]; return w; }).filter((w) => w > 0.01).length : 0;

  return (
    <div className="modelslayout">
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <RigViewer
          positions={fitted.positions} normals={fitted.normals} uvs={model.geo.uvs} indices={model.geo.indices} image={model.image}
          skin={skin ?? emptySkin(nv)} skeleton={data?.skeleton ?? { bones: [] }} anim={anim} playing={playing && !!anim} speed={speed}
          showBone={heat && bone !== null && data ? bone : null} selectedBone={bone} showBones={showBones && !!data}
          ghost={ghost && data ? ghostData : null}
          brush={{ on: paint && !!data, radius, strength }} version={0} onPaint={onPaint}
        />
        {data && (
          <div className="rigbar">
            <button className="btn sm" disabled={!anim} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={13} /> : <Play size={13} />} {playing ? "Pause" : "Play"}</button>
            <select className="input" value={animId} onChange={(e) => setAnimId(e.target.value)} style={{ maxWidth: 200 }}>
              {donor!.def.animations.map((a) => <option key={a.id} value={a.id}>{a.id}</option>)}
            </select>
            <label className="muted" style={{ fontSize: 12 }}>speed <input type="range" min={0.1} max={2} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ width: 80 }} /></label>
          </div>
        )}
      </div>

      <div className="card chared">
        <div className="eyebrow">1 · Pick what it should move like</div>
        <p className="muted" style={{ fontSize: 12, margin: "2px 0 8px" }}>Your model borrows the skeleton and animations of a unit from the game. A soldier marches, a tank drives, a ship sails.</p>
        {loadErr && <div className="bad">{loadErr}</div>}
        {!donors && !loadErr && <div className="muted">Reading the game's unit models…</div>}
        {donors && (
          <>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
              {CATS.filter((c) => counts.get(c)).map((c) => <button key={c} className={`pill selectable ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>{c} {counts.get(c)}</button>)}
            </div>
            <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 6 }} />
            <div className="donorlist">
              {shown.map((d) => <button key={d.def.name} className={`donor ${donor?.def.name === d.def.name ? "on" : ""}`} disabled={busy} onClick={() => void pick(d)}>{d.def.name}<span className="muted"> · {d.def.animations.length} animations</span></button>)}
              {!shown.length && <div className="muted" style={{ fontSize: 12 }}>Nothing here.</div>}
            </div>
          </>
        )}
        {err && <div className="bad" style={{ marginTop: 6 }}>{err}</div>}

        {data && donor && skin && (
          <>
            <div className="eyebrow" style={{ marginTop: 14 }}>2 · Fit it onto the unit</div>
            <p className="muted" style={{ fontSize: 12, margin: "2px 0 8px" }}>The blue ghost is the game's own model. Make yours stand where the ghost stands, facing the same way.</p>
            <div className="field"><label>Turn</label><div className="val">{[0, 90, 180, 270].map((a) => <button key={a} className={`btn sm ${yaw === a ? "primary" : ""}`} onClick={() => { setYaw(a); autoFit(data, donor.category, a); }}>{a}°</button>)}</div></div>
            <div className="field"><label>Size</label><div className="val"><input type="range" min={-2} max={3} step={0.005} value={Math.log10(scale)} onChange={(e) => setScale(Math.pow(10, Number(e.target.value)))} style={{ flex: 1 }} /><input type="number" className="input" style={{ width: 80 }} value={Math.round(scale * 1000) / 1000} step={0.05} onChange={(e) => setScale(Math.max(0.001, Number(e.target.value) || 1))} /></div></div>
            {(["Sideways", "Up", "Forward"] as const).map((l, i) => (
              <div className="field" key={l}><label>{l}</label><div className="val"><input type="range" min={-10} max={10} step={0.05} value={off[i]} onChange={(e) => setOff(off.map((v, k) => (k === i ? Number(e.target.value) : v)) as [number, number, number])} style={{ flex: 1 }} /><span className="mono" style={{ width: 44, textAlign: "right" }}>{off[i].toFixed(1)}</span></div></div>
            ))}
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button className="btn sm" onClick={() => autoFit(data, donor.category)}>Fit to the unit</button>
              <label className="muted" style={{ fontSize: 12 }}><input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} /> show ghost</label>
            </div>

            <div className="eyebrow" style={{ marginTop: 14 }}>3 · Attach it to the skeleton</div>
            <p className="muted" style={{ fontSize: 12, margin: "2px 0 8px" }}>
              {donor.category === "Soldiers" ? "For a person, copying the soldier's weights works best: arms follow arms, legs follow legs." : "For a vehicle, give each part of your model a bone: the body to the hull, a wheel to its wheel bone, the barrel to the gun."}
            </p>
            <button className={`btn ${donor.category === "Soldiers" ? "primary" : ""}`} onClick={copyFromDonor}><Wand2 size={14} /> Copy from the game's model</button>
            {model.parts.length > 0 && (
              <details open={donor.category !== "Soldiers"} style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer" }}>Give each part a bone ({model.parts.length} parts)</summary>
                <div className="partbones">
                  {model.parts.map((pt, i) => (
                    <div key={i} className="field" style={{ gridTemplateColumns: "1fr 1fr" }}>
                      <label title={pt.name}>{pt.name}</label>
                      <select className="input" value={partBones[i] ?? 0} onChange={(e) => setPartBones(partBones.map((b, k) => (k === i ? Number(e.target.value) : b)))}>
                        {bones.map((b) => <option key={b.index} value={b.index}>{b.name}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
                <button className={`btn ${donor.category !== "Soldiers" ? "primary" : ""}`} onClick={byParts}>Attach parts to these bones</button>
              </details>
            )}

            <div className="eyebrow" style={{ marginTop: 14 }}>4 · Fix it by hand</div>
            <p className="muted" style={{ fontSize: 12, margin: "2px 0 8px" }}>Press play above and look for parts that stretch or stay behind. Pick the bone that should move them, turn on the brush and paint on the model.</p>
            <div className="bonetree">
              {bones.map((b, i) => (
                <button key={b.index} className={`bone ${bone === b.index ? "on" : ""}`} style={{ paddingLeft: 6 + depthOf(bones, i) * 12 }} onClick={() => setBone(b.index)}>{b.name}</button>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12 }}>{bone !== null ? `${bones.find((b) => b.index === bone)?.name}: moves ${weighted.toLocaleString()} of ${nv.toLocaleString()} points` : ""}</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "6px 0" }}>
              <button className={`btn sm ${paint ? "primary" : ""}`} onClick={() => setPaint(!paint)}><Paintbrush size={13} /> {paint ? "Brush on" : "Brush"}</button>
              <button className="btn sm" onClick={smooth}><Eraser size={13} /> Smooth</button>
              <button className="btn sm ghost" disabled={!history.length} onClick={undo}><Undo2 size={13} /> Undo</button>
            </div>
            <div className="field"><label>Brush size</label><div className="val"><input type="range" min={0.05} max={3} step={0.05} value={radius} onChange={(e) => setRadius(Number(e.target.value))} style={{ flex: 1 }} /></div></div>
            <div className="field"><label>Strength</label><div className="val"><input type="range" min={0.05} max={1} step={0.05} value={strength} onChange={(e) => setStrength(Number(e.target.value))} style={{ flex: 1 }} /></div></div>
            <div style={{ display: "flex", gap: 12 }}>
              <label className="muted" style={{ fontSize: 12 }}><input type="checkbox" checked={heat} onChange={(e) => setHeat(e.target.checked)} /> show weights (red = moves with the bone)</label>
              <label className="muted" style={{ fontSize: 12 }}><input type="checkbox" checked={showBones} onChange={(e) => setShowBones(e.target.checked)} /> show skeleton</label>
            </div>

            <div className="eyebrow" style={{ marginTop: 14 }}>5 · Add to my mod</div>
            <div className="field"><label>Use as</label><div className="val">
              <select className="input" value={useAs} onChange={(e) => setUseAs(e.target.value)}>
                <option value="prop">Just add the entity</option>
                {mine.map((u) => <option key={u} value={u}>The look of my unit {u}</option>)}
              </select>
            </div></div>
            <button className="btn primary" disabled={!p.mod || !name.trim()} onClick={() => void install()}>Add moving model to my mod</button>
            {!p.mod && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Open or create a mod first.</div>}
            <div className="muted" style={{ fontSize: 12, marginTop: 8, lineHeight: 1.5 }}>
              Files go to <span className="mono">{DIR}</span> and <span className="mono">gfx/entities/</span>. The animations are the game's own, so the model must have the same kind of skeleton as the unit you picked. Not yet seen running in HOI4.
            </div>
            {note && <div style={{ marginTop: 8 }}>{note}</div>}
          </>
        )}
      </div>
    </div>
  );
}
