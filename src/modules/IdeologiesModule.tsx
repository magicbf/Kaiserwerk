// Ideologies: the game's four groups and your own, each with a colour, an icon and sub-ideologies.
// Events, focuses and decisions pick them from their menus.
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { addVanillaType, ideologyLoc, newGroup, parseIdeologies, removeVanillaType, setVanillaColor, writeIdeologies, IDEOLOGY_FILE, IDEOLOGY_LOC, VANILLA_IDEOLOGY_FILE, type IdeologyGroup } from "../../shared/ideologies";
import { locToText, parseLocLines } from "../../shared/loc";
import { IDEOLOGY_ICON, IconPicker, type PickResult } from "../components/IconPicker";
import { useIdeologies } from "../lib/ideologies";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const toHex = (c: [number, number, number]) => "#" + c.map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, "0")).join("");
const fromHex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const GFX = ["interface/ideologies.gfx", "interface/kaiserwerk_ideologies.gfx"];

export function IdeologiesModule() {
  const p = useProject();
  const editable = !!p.mod;
  const ideo = useIdeologies();
  const [sel, setSel] = useState<string | null>(null);
  const [d, setD] = useState<IdeologyGroup | null>(null);
  const [name, setName] = useState("");
  const [name0, setName0] = useState("");
  const [typeNames, setTypeNames] = useState<Record<string, string>>({});
  const [isNew, setIsNew] = useState(false);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = (k: string) => locToText(loc.get(k) ?? "");
  const icons = useSprites(ideo.groupIds.map((g) => `GFX_ideology_${g}`), GFX);
  const vanilla = d ? ideo.vanilla.has(d.id) : false;
  useEffect(() => { if (sel && !isNew) { const g = ideo.groups.find((x) => x.id === sel); if (g && !d) open(g, false); } }, [ideo.groups]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (g: IdeologyGroup, fresh: boolean) => {
    setD(structuredClone(g));
    const nm = fresh ? "" : text(g.id) || g.id.replace(/_/g, " ");
    setName(nm);
    setName0(nm);
    setTypeNames(Object.fromEntries(g.types.map((t) => [t, fresh ? "" : text(t)])));
    setIsNew(fresh);
    setExtra({});
    setSel(g.id);
    setMsg(null);
  };
  const startNew = () => {
    let id = "kw_ideology";
    for (let n = 2; ideo.groupIds.includes(id); n++) id = `kw_ideology_${n}`;
    open(newGroup(id), true);
  };
  const set = (patch: Partial<IdeologyGroup>) => setD((c) => (c ? { ...c, ...patch } : c));

  const save = async () => {
    if (!d || !editable) return;
    let g = d;
    let renamed = typeNames;
    if (isNew) {
      const id = `kw_${slug(name) || "ideology"}`;
      const base = id;
      let n = 2, fin = id;
      while (ideo.groupIds.includes(fin)) fin = `${base}_${n++}`;
      const ren = (t: string) => (t === `${d.id}_ideology` ? `${fin}_ideology` : t);
      g = { ...d, id: fin, types: d.types.map(ren) };
      renamed = Object.fromEntries(d.types.map((t) => [ren(t), typeNames[t] ?? ""]));
      setTypeNames(renamed);
    }
    const names = { name: name.trim() || g.id, types: Object.fromEntries(g.types.map((t) => [t, (renamed[t] ?? "").trim()])) };
    const was0 = ideo.groups.find((x) => x.id === g.id);
    // The game's own groups keep the game's words unless you typed something: only new sub-ideologies and a changed name are written.
    const only = vanilla && was0 ? { group: !!name.trim() && name.trim() !== name0, types: g.types.filter((t) => !was0.types.includes(t) || (typeNames[t] ?? "").trim() !== "") } : undefined;
    const files: Record<string, string> = { ...extra, [IDEOLOGY_LOC]: ideologyLoc(p.current(IDEOLOGY_LOC) ?? "", g, names, only) };
    if (vanilla) {
      let t = p.current(VANILLA_IDEOLOGY_FILE) ?? (await p.effective(VANILLA_IDEOLOGY_FILE));
      const was = ideo.groups.find((x) => x.id === g.id)!;
      for (const ty of g.types.filter((x) => !was.types.includes(x))) t = addVanillaType(t, g.id, ty);
      for (const ty of was.types.filter((x) => !g.types.includes(x))) t = removeVanillaType(t, g.id, ty);
      t = setVanillaColor(t, g.id, g.color);
      files[VANILLA_IDEOLOGY_FILE] = t;
    } else {
      const mine = parseIdeologies(p.current(IDEOLOGY_FILE) ?? "").filter((x) => x.id !== g.id);
      files[IDEOLOGY_FILE] = writeIdeologies([...mine, g]);
    }
    p.apply(`${isNew ? "Add" : "Change"} ideology ${names.name}`, files);
    setSel(g.id); setD(g); setIsNew(false); setExtra({});
    setMsg("Saved in your mod. It now shows up in the ideology menus of events, focuses and decisions.");
  };
  const remove = () => {
    if (!d || vanilla) return;
    const mine = parseIdeologies(p.current(IDEOLOGY_FILE) ?? "").filter((x) => x.id !== d.id);
    p.apply(`Remove ideology ${d.id}`, { [IDEOLOGY_FILE]: mine.length ? writeIdeologies(mine) : null });
    setD(null); setSel(null);
  };
  const onPick = (r: PickResult) => { setPicking(false); setExtra((x) => ({ ...x, ...r.files })); setMsg(`Icon ${r.name} chosen. Save to keep it.`); };
  const addType = () => {
    if (!d) return;
    const id = `${d.id}_${slug(`sub_${d.types.length + 1}`)}`;
    set({ types: [...d.types, id] });
    setTypeNames((t) => ({ ...t, [id]: "" }));
  };

  return (
    <div className="page wide">
      <div className="eyebrow">Politics</div>
      <h2>Ideologies</h2>
      <p className="lead">Make new ideologies and sub-ideologies with their own colour, name and icon. Anywhere you build effects by clicking (events, focuses, decisions), "Change government", "Party popularity" and "Add sub-ideology" list them.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "280px minmax(420px, 1fr)" }}>
        <div className="card">
          <div className="row between"><h3>Ideologies</h3><button className="btn primary sm" disabled={!editable} onClick={startNew}><Plus size={13} /> New</button></div>
          <div className="charcountrylist">
            {ideo.groups.map((g) => (
              <button key={g.id} className={sel === g.id ? "on" : ""} onClick={() => open(g, false)}>
                <span className="swatch" style={{ background: toHex(g.color), marginRight: 6 }} />
                {text(g.id) || g.id.replace(/_/g, " ")} <span className="muted mono">{ideo.vanilla.has(g.id) ? `${g.types.length} types` : "yours"}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="card chared">
          {!d && <p className="muted">Pick an ideology or make a new one.</p>}
          {d && (
            <>
              <div className="ideobanner" style={{ background: `linear-gradient(100deg, ${toHex(d.color)}, #0c1729 80%)` }}>
                <span className="evpic" style={{ width: 56, height: 56 }}>{icons.get(`GFX_ideology_${d.id}`) ? <img src={icons.get(`GFX_ideology_${d.id}`)} alt="" /> : <ImageIcon size={22} />}</span>
                <div><b style={{ fontSize: 20 }}>{name || "New ideology"}</b><div className="muted mono" style={{ fontSize: 11 }}>{d.id}{vanilla ? " · from the game" : ""}</div></div>
                {!isNew && !vanilla && <button className="btn sm ghost" style={{ marginLeft: "auto" }} onClick={remove}><Trash2 size={13} /> Delete</button>}
              </div>
              <div className="field"><label>Name</label><div className="val"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Syndicalism" /></div></div>
              <div className="field"><label>Colour</label><div className="val">
                <input type="color" value={toHex(d.color)} onChange={(e) => set({ color: fromHex(e.target.value) })} />
                <span className="mono muted">{d.color.join(" ")}</span>
              </div></div>
              <div className="field"><label>Icon</label><div className="val">
                <span className="evpic" style={{ width: 40, height: 40 }}>{icons.get(`GFX_ideology_${d.id}`) ? <img src={icons.get(`GFX_ideology_${d.id}`)} alt="" /> : <ImageIcon size={18} />}</span>
                <button className="btn sm" disabled={isNew && !name.trim()} onClick={() => setPicking(true)}>Choose or upload an icon</button>
                {isNew && !name.trim() && <span className="muted">Name it first</span>}
              </div></div>
              <div className="eyebrow">Sub-ideologies</div>
              {d.types.map((t) => (
                <div key={t} className="row" style={{ marginBottom: 6 }}>
                  <input className="input" value={typeNames[t] ?? ""} placeholder={t.replace(/_/g, " ")} onChange={(e) => setTypeNames((n) => ({ ...n, [t]: e.target.value }))} />
                  <span className="muted mono" style={{ fontSize: 11 }}>{t}</span>
                  {d.types.length > 1 && <button className="iconbtn" aria-label="Remove" onClick={() => set({ types: d.types.filter((x) => x !== t) })}><Trash2 size={13} /></button>}
                </div>
              ))}
              <button className="btn sm" onClick={addType}><Plus size={13} /> Add a sub-ideology</button>
              {!vanilla && (
                <>
                  <div className="eyebrow">What governments of this ideology may do</div>
                  <label className="check"><input type="checkbox" checked={d.canForceGovernment} onChange={(e) => set({ canForceGovernment: e.target.checked })} /> Force a government change in other countries</label>
                  <label className="check"><input type="checkbox" checked={d.canPuppet} onChange={(e) => set({ canPuppet: e.target.checked })} /> Make puppets</label>
                  <label className="check"><input type="checkbox" checked={d.canSendVolunteers} onChange={(e) => set({ canSendVolunteers: e.target.checked })} /> Send volunteers</label>
                  <label className="check"><input type="checkbox" checked={d.canHostExile} onChange={(e) => set({ canHostExile: e.target.checked })} /> Host governments in exile</label>
                  <div className="field"><label>World tension from war</label><div className="val"><input type="range" min={0} max={1} step={0.05} value={d.warImpact} onChange={(e) => set({ warImpact: Number(e.target.value) })} /> {Math.round(d.warImpact * 100)}%</div></div>
                </>
              )}
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn primary" disabled={!editable || (isNew && !name.trim())} onClick={() => void save()}>Save ideology</button>
                {msg && <span className="muted">{msg}</span>}
              </div>
            </>
          )}
        </div>
      </div>
      {picking && d && <IconPicker kind={IDEOLOGY_ICON} current={`GFX_ideology_${d.id}`} suggestName={isNew ? slug(name) || "ideology" : d.id} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  );
}
