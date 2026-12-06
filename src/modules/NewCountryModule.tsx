// New country wizard: one page, live flag preview, creates every file the game needs.
import { Check, Flag, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as se from "../../shared/stateEdit";
import { COUNTRY_LOC_FILE, COUNTRY_TAGS_FILE, CULTURES, IDEOLOGIES, IDEOLOGY_LABEL, newCountryFiles, popularities, safeFileName, tagProblem, type Ideology, type NewCountry } from "../../shared/countryGen";
import { FLAG_DESIGNS, FLAG_SIZES, encodeTga, flagFiles, renderFlag, toBase64, type FlagDesign, type RGB } from "../../shared/flag";
import { loadPicture, pictureRgba } from "../lib/iconArt";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";

const hex = (c: RGB) => "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

interface Pic { img: HTMLImageElement; zoom: number; panX: number; panY: number }

function FlagPreview({ design, colors, scale = 3, pic }: { design: FlagDesign; colors: RGB[]; scale?: number; pic?: Pic | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const px = pic ? pictureRgba(pic.img, 82, 52, pic.zoom, pic.panX, pic.panY) : renderFlag(design, colors, 82, 52);
    ctx.putImageData(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, 82, 52), 0, 0);
  }, [design, colors, pic]);
  return <canvas ref={ref} width={82} height={52} className="flagcanvas" style={{ width: 82 * scale, height: 52 * scale }} />;
}

export function NewCountryModule() {
  const { setModule, loadMap, map } = useApp();
  const p = useProject();
  const world = useWorld();
  useEffect(() => {
    if (!map) loadMap();
  }, [map, loadMap]);

  const [tag, setTag] = useState("");
  const [name, setName] = useState("");
  const [adj, setAdj] = useState("");
  const [color, setColor] = useState<RGB>([86, 120, 168]);
  const [pic, setPic] = useState<Pic | null>(null);
  const [picErr, setPicErr] = useState<string | null>(null);
  const [design, setDesign] = useState<FlagDesign>("vertical3");
  const [flagColors, setFlagColors] = useState<RGB[]>([[20, 40, 110], [235, 235, 235], [170, 30, 40]]);
  const [culture, setCulture] = useState("western_european");
  const [ideology, setIdeology] = useState<Ideology>("neutrality");
  const [popularity, setPopularity] = useState(60);
  const [elections, setElections] = useState(false);
  const [capitalText, setCapitalText] = useState("");
  const [giveCapital, setGiveCapital] = useState(true);
  const [stability, setStability] = useState(50);
  const [warSupport, setWarSupport] = useState(30);
  const [slots, setSlots] = useState(3);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tags = useMemo(() => new Set(world?.countries.map((c) => c.tag) ?? []), [world]);
  const tagErr = tag ? tagProblem(tag, tags) : null;
  const capital = world?.states.find((s) => String(s.id) === capitalText.trim() || s.name.toLowerCase() === capitalText.trim().toLowerCase()) ?? null;
  const pops = popularities(ideology, popularity);
  const nColors = FLAG_DESIGNS.find((d) => d.id === design)!.colors;
  const ready = !!p.mod && !!world && !!tag && !tagErr && !!name.trim();

  const create = async () => {
    if (!ready || !world) return;
    setError(null);
    try {
      const c: NewCountry = {
        tag,
        name: name.trim(),
        adjective: adj.trim() || name.trim(),
        color,
        culture,
        ideology,
        popularity,
        capital: capital?.id ?? null,
        electionsAllowed: elections,
        stability,
        warSupport,
        researchSlots: slots,
      };
      const used = new Set(world.countries.map((x) => x.file?.toLowerCase()));
      let rel = `common/countries/${safeFileName(c.name)}.txt`;
      if (used.has(rel.toLowerCase())) rel = `common/countries/${safeFileName(c.name)} ${tag}.txt`;
      const files: Record<string, string> = {
        ...newCountryFiles(c, p.current(COUNTRY_TAGS_FILE) ?? "", p.current(COUNTRY_LOC_FILE) ?? "", rel),
        ...(pic
          ? Object.fromEntries(FLAG_SIZES.map((z) => [`${z.dir}/${tag}.tga`, toBase64(encodeTga(pictureRgba(pic.img, z.w, z.h, pic.zoom, pic.panX, pic.panY), z.w, z.h))]))
          : flagFiles(tag, design, flagColors.slice(0, nColors))),
      };
      if (capital && giveCapital) {
        let t = await p.effective(capital.file);
        t = se.setOwner(t, tag);
        t = se.setController(t, null);
        t = se.setCores(t, [...capital.cores, tag]);
        files[capital.file] = t;
      }
      p.apply(`Create country ${c.name} (${tag})`, files);
      setDone(`${c.name} (${tag})`);
    } catch (e) {
      setError(String(e));
    }
  };

  if (!p.mod)
    return (
      <div className="empty">
        <div className="inner">
          <h2>No mod open</h2>
          <p>A new country is written into your mod. Create or open one first.</p>
          <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
        </div>
      </div>
    );

  if (done)
    return (
      <div className="empty">
        <div className="inner">
          <Check size={36} color="var(--kw-state-success)" />
          <h2>{done} is ready</h2>
          <p>Its tag, country file, history, names and flags are in your mod as unsaved changes. Save to write them, or undo with Ctrl+Z.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button className="btn primary" onClick={() => setModule("countries")}>Show on the map</button>
            <button className="btn" onClick={() => { setDone(null); setTag(""); setName(""); setAdj(""); }}>Make another</button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="page">
      <div className="eyebrow">Wizard</div>
      <h2>New country</h2>
      <p className="lead">Everything the game needs for a playable country: its tag, colour, flag, government and starting capital. You can change all of it later.</p>
      <datalist id="kw-states">
        {world?.states.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
      </datalist>
      <div className="cards wizard">
        <div className="card">
          <h3>Identity</h3>
          <div className="field"><label>Tag</label><div className="val">
            <input className="input mono" style={{ width: 80 }} maxLength={3} value={tag} placeholder="KWR" onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            {tag && <span className={tagErr ? "bad" : "good"}>{tagErr ?? "Free"}</span>}
          </div></div>
          <div className="field"><label>Name</label><div className="val"><input className="input" value={name} placeholder="Kaiserreich of Rhineland" onChange={(e) => setName(e.target.value)} /></div></div>
          <div className="field"><label>Adjective</label><div className="val"><input className="input" value={adj} placeholder={name || "Rhenish"} onChange={(e) => setAdj(e.target.value)} /></div></div>
          <div className="field"><label>Culture</label><div className="val">
            <select className="input" value={culture} onChange={(e) => setCulture(e.target.value)}>
              {CULTURES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div></div>
          <div className="muted" style={{ fontSize: 12 }}>Culture picks the unit models and portraits the game uses.</div>
        </div>

        <div className="card">
          <h3>Look</h3>
          <div className="field"><label>Map colour</label><div className="val">
            <input type="color" className="swatchpick" value={hex(color)} onChange={(e) => setColor(unhex(e.target.value))} />
            <span className="mono muted">{color.join(" ")}</span>
          </div></div>
          <div className="field"><label>Flag</label><div className="val">
            <select className="input" value={design} onChange={(e) => setDesign(e.target.value as FlagDesign)}>
              {FLAG_DESIGNS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
            {flagColors.slice(0, nColors).map((c, i) => (
              <input key={i} type="color" className="swatchpick" value={hex(c)} onChange={(e) => setFlagColors((fc) => fc.map((x, k) => (k === i ? unhex(e.target.value) : x)))} />
            ))}
          </div></div>
          <div className="field"><label>Or your own picture</label><div className="val">
            <label className="btn sm" style={{ cursor: "pointer" }}>
              {pic ? "Change picture" : "Choose a picture"}
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setPic({ img: await loadPicture(f), zoom: 1, panX: 0, panY: 0 }); setPicErr(null); } catch (x) { setPicErr(String(x instanceof Error ? x.message : x)); }
              }} />
            </label>
            {pic && <button className="btn sm ghost" onClick={() => setPic(null)}>Use a generated flag</button>}
            {picErr && <span className="bad" style={{ fontSize: 12 }}>{picErr}</span>}
          </div></div>
          {pic && (
            <div className="sliders">
              <label>Zoom<input type="range" min={1} max={3} step={0.05} value={pic.zoom} onChange={(e) => setPic({ ...pic, zoom: Number(e.target.value) })} /></label>
              <label>Left / right<input type="range" min={-1} max={1} step={0.05} value={pic.panX} onChange={(e) => setPic({ ...pic, panX: Number(e.target.value) })} /></label>
              <label>Up / down<input type="range" min={-1} max={1} step={0.05} value={pic.panY} onChange={(e) => setPic({ ...pic, panY: Number(e.target.value) })} /></label>
            </div>
          )}
          <div style={{ display: "flex", gap: 16, alignItems: "flex-end", marginTop: 8 }}>
            <FlagPreview design={design} colors={flagColors.slice(0, nColors)} pic={pic} />
            <FlagPreview design={design} colors={flagColors.slice(0, nColors)} scale={1} pic={pic} />
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            <Flag size={12} /> Written as the large, medium and small TGA flags. You can replace them with your own art later.
          </div>
        </div>

        <div className="card">
          <h3>Politics</h3>
          <div className="pillrow">
            {IDEOLOGIES.map((i) => (
              <button key={i} className={`pill selectable ${ideology === i ? "on" : ""}`} onClick={() => setIdeology(i)}>{IDEOLOGY_LABEL[i]}</button>
            ))}
          </div>
          <div className="field"><label>Ruling party</label><div className="val">
            <input type="range" min={20} max={100} value={popularity} onChange={(e) => setPopularity(Number(e.target.value))} />
            <span className="mono">{popularity}%</span>
          </div></div>
          <div className="popbar">
            {IDEOLOGIES.map((i) => <span key={i} className={`ideo-${i}`} style={{ flex: pops[i] || 0.0001 }} title={`${IDEOLOGY_LABEL[i]} ${pops[i]}%`} />)}
          </div>
          <label className="check"><input type="checkbox" checked={elections} onChange={(e) => setElections(e.target.checked)} /> Holds elections</label>
          <div className="numgrid" style={{ marginTop: 10 }}>
            <label><span>Stability %</span><input className="input" type="number" min={0} max={100} value={stability} onChange={(e) => setStability(Number(e.target.value))} /></label>
            <label><span>War support %</span><input className="input" type="number" min={0} max={100} value={warSupport} onChange={(e) => setWarSupport(Number(e.target.value))} /></label>
            <label><span>Research slots</span><input className="input" type="number" min={1} max={6} value={slots} onChange={(e) => setSlots(Number(e.target.value))} /></label>
          </div>
        </div>

        <div className="card">
          <h3>Start</h3>
          <div className="field"><label>Capital state</label><div className="val">
            <input className="input" list="kw-states" style={{ width: 120 }} placeholder="State id" value={capitalText} onChange={(e) => setCapitalText(e.target.value)} />
            {capital && <span className="good">{capital.name}{capital.owner ? ` (now ${capital.owner})` : ""}</span>}
          </div></div>
          <label className="check">
            <input type="checkbox" checked={giveCapital} disabled={!capital} onChange={(e) => setGiveCapital(e.target.checked)} /> Give this state to the new country and make it a core
          </label>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            A country with no states does not exist at game start, but it can still be released or created by events. Add more states afterwards with the Paint tool on the map.
          </div>
          {error && <div className="bad" style={{ marginTop: 8 }}>{error}</div>}
          <button className="btn primary" style={{ marginTop: 14 }} disabled={!ready} onClick={() => void create()}>
            <Wand2 size={14} /> Create {name.trim() || "country"}
          </button>
        </div>
      </div>
    </div>
  );
}
