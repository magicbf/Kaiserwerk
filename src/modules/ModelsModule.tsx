// 3D models: open a glb, gltf or obj file, see how big it is next to a game unit, and add it to the mod as a still model.
// Still means no skeleton and no animation: it works for props and buildings, and for a unit type that does not need to move its parts.
import { Box, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { encodeDds } from "../../shared/dds";
import { setValue } from "../../shared/edit";
import { toBase64 } from "../../shared/flag";
import { parseSubUnits } from "../../shared/divisions";
import { writeMesh } from "../../shared/pdxmesh";
import { bounds, buildStaticMesh, entityFiles, entityName } from "../../shared/staticmesh";
import { RigStudio } from "../components/RigStudio";
import { ModelViewer, type RefModel } from "../components/ModelViewer";
import { api } from "../lib/api";
import { loadModelFile, referenceGeometry, type Loaded } from "../lib/model3d";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

const UNIT_FILE = "common/units/kaiserwerk_units.txt";
const DIR = "gfx/models/kaiserwerk/";
const REFS = [
  { id: "none", label: "Nothing", file: "", scale: 1 },
  { id: "inf", label: "Infantryman (game scale)", file: "gfx/models/units/western_european_infantry.mesh", scale: 0.8 },
  { id: "tank", label: "Light tank", file: "gfx/models/units/tanks/ENG_tank_light.mesh", scale: 1 },
  { id: "ship", label: "Battleship", file: "gfx/models/units/ships/generic_battleship.mesh", scale: 1 },
];
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "model";

export function ModelsModule() {
  const { settings } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [model, setModel] = useState<Loaded | null>(null);
  const [fileName, setFileName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [yaw, setYaw] = useState(0);
  const [refId, setRefId] = useState("inf");
  const [ref, setRef] = useState<RefModel | null>(null);
  const [name, setName] = useState("");
  const [useAs, setUseAs] = useState("prop");
  const [note, setNote] = useState<string | null>(null);
  const [tab, setTab] = useState<"still" | "moving">("still");
  const editable = !!p.mod;

  useEffect(() => {
    const r = REFS.find((x) => x.id === refId)!;
    if (!game || !r.file) { setRef(null); return; }
    let live = true;
    api.gameReadBinary(game, r.file).then(referenceGeometry).then((g) => live && setRef({ geometry: g as THREE.BufferGeometry, scale: r.scale }), () => live && setRef(null));
    return () => { live = false; };
  }, [refId, game]);

  const size = useMemo(() => {
    if (!model) return null;
    const { min, max } = bounds(model.geo.positions);
    const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180);
    // size after turning around the vertical axis
    const xs: number[] = [], zs: number[] = [];
    for (let i = 0; i < model.geo.positions.length; i += 3) {
      const x = model.geo.positions[i], z = model.geo.positions[i + 2];
      xs.push(x * c + z * s);
      zs.push(-x * s + z * c);
    }
    const w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs);
    return { w: w * scale, h: (max[1] - min[1]) * scale, d: d * scale };
  }, [model, scale, yaw]);

  const mine = parseSubUnits(p.current(UNIT_FILE) ?? "");

  const open = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    setNote(null);
    try {
      const m = await loadModelFile(f);
      setModel(m);
      setFileName(f.name);
      setName(slug(f.name.replace(/\.[^.]+$/, "")));
      // start at about the height of a soldier next to the reference
      const { min, max } = bounds(m.geo.positions);
      const h = max[1] - min[1];
      setScale(h > 0 ? Math.round((6 / h) * 1000) / 1000 : 1);
      setYaw(0);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  };

  const install = async () => {
    if (!model || !game || !p.mod) return;
    const id = "kw_" + slug(name).replace(/^kw_/, "");
    const files: Record<string, string> = {};
    // the picture: the model's own, or plain grey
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
    // flat "no specular, no bump" pictures that the game's own empty model uses
    files[`${DIR}nospec.dds`] = toBase64(await api.gameReadBinary(game, "gfx/models/nospec.dds"));
    // the shape: scaled and turned as shown, standing on the ground
    const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180);
    const pos: number[] = [], nor: number[] = [];
    const g = model.geo;
    for (let i = 0; i < g.positions.length; i += 3) {
      const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2];
      pos.push(x * c + z * s, y, -x * s + z * c);
      const nx = g.normals[i], nz = g.normals[i + 2];
      nor.push(nx * c + nz * s, g.normals[i + 1], -nx * s + nz * c);
    }
    const b = bounds(pos);
    for (let i = 0; i < pos.length; i += 3) { pos[i] -= (b.min[0] + b.max[0]) / 2; pos[i + 1] -= b.min[1]; pos[i + 2] -= (b.min[2] + b.max[2]) / 2; }
    const mesh = buildStaticMesh(id, { positions: pos, normals: nor, uvs: g.uvs, indices: g.indices }, { diffuse: `${id}_diffuse.dds`, normal: "nospec.dds", spec: "nospec.dds" });
    files[`${DIR}${id}.mesh`] = toBase64(writeMesh(mesh));
    const e = entityFiles(id, `${DIR}${id}.mesh`, scale);
    files[`gfx/entities/kaiserwerk_${id}.gfx`] = e.gfx;
    files[`gfx/entities/kaiserwerk_${id}.asset`] = e.asset;
    let label = `Model ${name}`;
    if (useAs !== "prop") {
      const u = mine.find((x) => x.id === useAs);
      if (u) {
        files[UNIT_FILE] = setValue(p.current(UNIT_FILE) ?? "", ["sub_units", u.id, "sprite"], id);
        label = `Model ${name} for ${u.id}`;
      }
    }
    p.apply(label, files);
    setNote(
      useAs === "prop"
        ? `Added. The entity is called ${entityName(id)}; use it wherever the game asks for an entity.`
        : `Added, and ${useAs} now shows it (its sprite is ${id}, and the game looks for ${entityName(id)}). I could not run this in the game, so check how it looks and tell me if it is turned or sized wrong.`,
    );
  };

  return (
    <div className="page">
      <div className="eyebrow">Content</div>
      <h2>3D models</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview) to add models. You can still look at a model here.</p>}
      <div className="modtabs">
        <label className="btn primary" style={{ cursor: "pointer", display: "inline-flex", gap: 6 }}>
          <Upload size={14} /> {model ? "Open another file" : "Open a model file"}
          <input type="file" accept=".glb,.gltf,.obj" hidden onChange={(e) => void open(e.target.files?.[0])} />
        </label>
        <button className={`pill selectable ${tab === "still" ? "on" : ""}`} onClick={() => setTab("still")}>Still model</button>
        <button className={`pill selectable ${tab === "moving" ? "on" : ""}`} onClick={() => setTab("moving")}>Moving model (uses the game's animations)</button>
        {err && <span className="bad">{err}</span>}
      </div>
      {tab === "moving" && (model ? <RigStudio model={model} name={name} /> : <div className="card modelhint muted" style={{ position: "static", padding: 24 }}><Box size={28} /> Open a .glb, .gltf or .obj file first. Then pick a unit from the game, and your model will move the way it does.</div>)}
      {tab === "still" && <div className="modelslayout">
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <ModelViewer model={model} scale={scale} yaw={yaw} reference={ref} />
          {!model && <div className="modelhint muted"><Box size={28} /> Open a .glb, .gltf or .obj file to see it here.</div>}
        </div>
        <div className="card chared">
          {model && size && (
            <>
              <div className="muted" style={{ fontSize: 12, margin: "8px 0" }}>{fileName} · {(model.geo.indices.length / 3).toLocaleString()} triangles · {model.image ? "has a picture" : "no picture, will be grey"}</div>
              <div className="field"><label>Size</label><div className="val"><input type="range" min={-2} max={3} step={0.01} value={Math.log10(scale)} onChange={(e) => setScale(Math.round(Math.pow(10, Number(e.target.value)) * 1000) / 1000)} style={{ flex: 1 }} /><input type="number" className="input" style={{ width: 80 }} value={scale} step={0.1} onChange={(e) => setScale(Math.max(0.001, Number(e.target.value) || 1))} /></div></div>
              <div className="field"><label>Turn</label><div className="val">
                {[0, 90, 180, 270].map((a) => <button key={a} className={`btn sm ${yaw === a ? "primary" : ""}`} onClick={() => setYaw(a)}>{a}°</button>)}
              </div></div>
              <div className="field"><label>Next to</label><div className="val"><select className="input" value={refId} onChange={(e) => setRefId(e.target.value)}>{REFS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div></div>
              <div className="dstats">
                <div><b>{size.w.toFixed(1)}</b><span className="muted">wide</span></div>
                <div><b>{size.h.toFixed(1)}</b><span className="muted">tall</span></div>
                <div><b>{size.d.toFixed(1)}</b><span className="muted">deep</span></div>
                <div><b>{(size.h / 5.9).toFixed(1)}×</b><span className="muted">a soldier</span></div>
              </div>
              {model.geo.indices.length / 3 > 30000 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>That is a lot of triangles for the game; many units on screen will be slow. Under 10,000 is comfortable.</div>}

              <div className="eyebrow" style={{ marginTop: 16 }}>Add to my mod</div>
              <div className="field"><label>Name</label><div className="val"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div></div>
              <div className="field"><label>Use as</label><div className="val">
                <select className="input" value={useAs} onChange={(e) => setUseAs(e.target.value)}>
                  <option value="prop">A still model (prop or building)</option>
                  {mine.map((u) => <option key={u.id} value={u.id}>The look of my unit {u.id}</option>)}
                </select>
              </div></div>
              <button className="btn primary" disabled={!editable || !name.trim() || !game} onClick={() => void install()}>Add to my mod</button>
              <div className="muted" style={{ fontSize: 12, marginTop: 8, lineHeight: 1.5 }}>
                The model is saved as a still mesh: no skeleton, no animations, so it does not move or march. The game's own file layout is used, but I have not seen it run in HOI4 yet.
                Files go to <span className="mono">{DIR}</span> and <span className="mono">gfx/entities/</span>.
              </div>
              {note && <div style={{ marginTop: 8 }}>{note}</div>}
            </>
          )}
        </div>
      </div>}
    </div>
  );
}
