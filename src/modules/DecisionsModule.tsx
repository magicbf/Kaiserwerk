// Decisions: categories on the decisions screen and the decisions inside them, built from lists.
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES_FILE, DECISIONS_FILE, parseCategories, parseDecisions, upsertBy, writeCategories, writeDecisions, type Decision, type DecisionCategory } from "../../shared/decisions";
import { locToText, parseLocLines, removeLocKey } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import { CATEGORY_ICON, DECISION_ICON, IconPicker, type IconKind, type PickResult } from "../components/IconPicker";
import { ScriptBuilder } from "../components/ScriptBuilder";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";

const LOC_FILE = "localisation/english/replace/kaiserwerk_decisions_l_english.yml";
const GFX = ["interface/decisions.gfx", "interface/kaiserwerk_decisions.gfx"];
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "x";

type Sel = { kind: "cat"; id: string } | { kind: "dec"; id: string } | null;

export function DecisionsModule() {
  const { loadMap, map } = useApp();
  const p = useProject();
  const world = useWorld();
  useEffect(() => {
    if (!map) loadMap();
  }, [map, loadMap]);
  const editable = !!p.mod;
  const cats = useMemo(() => parseCategories(p.current(CATEGORIES_FILE) ?? ""), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const decs = useMemo(() => parseDecisions(p.current(DECISIONS_FILE) ?? ""), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const modLoc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = (k: string) => locToText(modLoc.get(k) ?? "");

  const [sel, setSel] = useState<Sel>(null);
  const [cat, setCat] = useState<DecisionCategory | null>(null);
  const [dec, setDec] = useState<Decision | null>(null);
  const [nm, setNm] = useState("");
  const [desc, setDesc] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState<IconKind | null>(null);
  const pics = useSprites([...cats.map((c) => c.icon), ...decs.map((d) => d.icon), cat?.icon ?? "", dec?.icon ?? ""].filter(Boolean), GFX);

  const reset = () => { setCat(null); setDec(null); setExtra({}); };
  const openCat = (c: DecisionCategory, fresh: boolean) => { reset(); setCat(structuredClone(c)); setNm(fresh ? "" : text(c.id)); setDesc(fresh ? "" : text(`${c.id}_desc`)); setIsNew(fresh); setSel({ kind: "cat", id: c.id }); };
  const openDec = (d: Decision, fresh: boolean) => { reset(); setDec(structuredClone(d)); setNm(fresh ? "" : text(d.id)); setDesc(fresh ? "" : text(`${d.id}_desc`)); setIsNew(fresh); setSel({ kind: "dec", id: d.id }); };
  const freshId = (prefix: string, taken: string[], name: string) => {
    const base = `kw_${prefix}_${slug(name)}`;
    let id = base;
    for (let n = 2; taken.includes(id); n++) id = `${base}_${n}`;
    return id;
  };

  const saveCat = () => {
    if (!cat) return;
    const c = isNew ? { ...cat, id: freshId("cat", cats.map((x) => x.id), nm) } : cat;
    let loc = setLocKey(p.current(LOC_FILE) ?? "", "english", c.id, nm.trim());
    loc = desc.trim() ? setLocKey(loc, "english", `${c.id}_desc`, desc.trim()) : removeLocKey(loc, `${c.id}_desc`);
    p.apply(`${isNew ? "Add" : "Change"} decision category ${nm}`, { ...extra, [CATEGORIES_FILE]: writeCategories(upsertBy(cats, c)), [LOC_FILE]: loc });
    setCat(c); setIsNew(false); setExtra({}); setSel({ kind: "cat", id: c.id });
  };
  const saveDec = () => {
    if (!dec) return;
    const d = isNew ? { ...dec, id: freshId("dec", decs.map((x) => x.id), nm) } : dec;
    let loc = setLocKey(p.current(LOC_FILE) ?? "", "english", d.id, nm.trim());
    loc = desc.trim() ? setLocKey(loc, "english", `${d.id}_desc`, desc.trim()) : removeLocKey(loc, `${d.id}_desc`);
    p.apply(`${isNew ? "Add" : "Change"} decision ${nm}`, { ...extra, [DECISIONS_FILE]: writeDecisions(upsertBy(decs, d)), [LOC_FILE]: loc });
    setDec(d); setIsNew(false); setExtra({}); setSel({ kind: "dec", id: d.id });
  };
  const delCat = (c: DecisionCategory) => {
    const keep = decs.filter((d) => d.category !== c.id);
    let loc = p.current(LOC_FILE) ?? "";
    for (const k of [c.id, `${c.id}_desc`, ...decs.filter((d) => d.category === c.id).flatMap((d) => [d.id, `${d.id}_desc`])]) loc = removeLocKey(loc, k);
    p.apply(`Remove decision category ${c.id}`, { [CATEGORIES_FILE]: writeCategories(cats.filter((x) => x.id !== c.id)), [DECISIONS_FILE]: writeDecisions(keep), [LOC_FILE]: loc });
    reset(); setSel(null);
  };
  const delDec = (d: Decision) => {
    p.apply(`Remove decision ${d.id}`, { [DECISIONS_FILE]: writeDecisions(decs.filter((x) => x.id !== d.id)), [LOC_FILE]: removeLocKey(removeLocKey(p.current(LOC_FILE) ?? "", d.id), `${d.id}_desc`) });
    reset(); setSel(null);
  };

  const onPick = (r: PickResult) => {
    const kind = picking;
    setPicking(null);
    if (kind === CATEGORY_ICON) setCat((c) => (c ? { ...c, icon: r.name } : c));
    else setDec((d) => (d ? { ...d, icon: r.name } : d));
    setExtra((e) => ({ ...e, ...r.files }));
  };
  const setD = (patch: Partial<Decision>) => setDec((d) => (d ? { ...d, ...patch } : d));
  const tags = world?.countries ?? [];

  return (
    <div className="page wide">
      <div className="eyebrow">Content</div>
      <h2>Decisions</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "280px minmax(420px, 1fr)" }}>
        <div className="card">
          <div className="row between"><h3>Your decisions</h3><button className="btn primary sm" disabled={!editable} onClick={() => openCat({ id: "", icon: "", priority: 50, tag: "" }, true)}><Plus size={13} /> Category</button></div>
          <div className="charcountrylist">
            {cats.map((c) => (
              <div key={c.id}>
                <button className={sel?.kind === "cat" && sel.id === c.id ? "on" : ""} style={{ fontWeight: 600, width: "100%" }} onClick={() => openCat(c, false)}>{text(c.id) || c.id}</button>
                {decs.filter((d) => d.category === c.id).map((d) => (
                  <button key={d.id} className={sel?.kind === "dec" && sel.id === d.id ? "on" : ""} style={{ paddingLeft: 22, width: "100%" }} onClick={() => openDec(d, false)}>{text(d.id) || d.id}</button>
                ))}
                <button className="btn sm ghost" style={{ marginLeft: 18 }} onClick={() => openDec({ id: "", category: c.id, icon: "", cost: 50, daysRemove: 0, daysReEnable: 0, fireOnce: false, visible: "", available: "", complete: "", remove: "", aiBase: 0 }, true)}><Plus size={12} /> Decision</button>
              </div>
            ))}
            {!cats.length && <p className="muted">Start with a category: the group your decisions appear in.</p>}
          </div>
        </div>

        <div className="card chared">
          {!cat && !dec && <p className="muted">Pick a category or decision, or make a new one.</p>}
          {cat && (
            <>
              <div className="row between"><h3>{isNew ? "New category" : text(cat.id) || cat.id}</h3>{!isNew && <button className="btn sm ghost" onClick={() => delCat(cat)}><Trash2 size={13} /> Delete with its decisions</button>}</div>
              <div className="field"><label>Name</label><div className="val"><input className="input" value={nm} onChange={(e) => setNm(e.target.value)} placeholder="Reforms" /></div></div>
              <div className="field"><label>Text</label><div className="val"><textarea className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></div></div>
              <div className="field"><label>Icon</label><div className="val">
                <span className="charpic" style={{ width: 51, height: 40 }}>{pics.get(cat.icon) ? <img src={pics.get(cat.icon)} alt="" /> : <ImageIcon size={18} />}</span>
                <button className="btn sm" onClick={() => setPicking(CATEGORY_ICON)}>{cat.icon ? "Change icon" : "Choose an icon"}</button>
              </div></div>
              <div className="field"><label>Only for</label><div className="val">
                <input className="input" style={{ width: 90 }} placeholder="everyone" list="kw-dtags" value={cat.tag} onChange={(e) => setCat({ ...cat, tag: e.target.value.toUpperCase().slice(0, 3) })} />
                <datalist id="kw-dtags">{tags.map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
              </div></div>
              <div className="field"><label>Order</label><div className="val"><input type="number" className="input" style={{ width: 80 }} value={cat.priority} onChange={(e) => setCat({ ...cat, priority: Number(e.target.value) || 0 })} /><span className="muted" style={{ fontSize: 12 }}>higher shows first</span></div></div>
              <button className="btn primary" style={{ marginTop: 12 }} disabled={!editable || !nm.trim()} onClick={saveCat}>{isNew ? "Add to my mod" : "Save changes"}</button>
            </>
          )}
          {dec && (
            <>
              <div className="row between"><h3>{isNew ? "New decision" : text(dec.id) || dec.id}</h3>{!isNew && <button className="btn sm ghost" onClick={() => delDec(dec)}><Trash2 size={13} /> Delete</button>}</div>
              <div className="field"><label>Name</label><div className="val"><input className="input" value={nm} onChange={(e) => setNm(e.target.value)} placeholder="Land Reform" /></div></div>
              <div className="field"><label>Text</label><div className="val"><textarea className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></div></div>
              <div className="field"><label>Icon</label><div className="val">
                <span className="charpic" style={{ width: 66, height: 64 }}>{pics.get(dec.icon) ? <img src={pics.get(dec.icon)} alt="" /> : <ImageIcon size={18} />}</span>
                <button className="btn sm" onClick={() => setPicking(DECISION_ICON)}>{dec.icon ? "Change icon" : "Choose an icon"}</button>
              </div></div>
              <div className="field"><label>Cost</label><div className="val"><input type="number" className="input" style={{ width: 80 }} value={dec.cost} onChange={(e) => setD({ cost: Number(e.target.value) || 0 })} /> political power</div></div>
              <div className="field"><label>Timing</label><div className="val">
                <label>Takes <input type="number" className="input" style={{ width: 70 }} min={0} value={dec.daysRemove} onChange={(e) => setD({ daysRemove: Math.max(0, Number(e.target.value) || 0) })} /> days (0 = instant)</label>
                <label>Again after <input type="number" className="input" style={{ width: 70 }} min={0} value={dec.daysReEnable} onChange={(e) => setD({ daysReEnable: Math.max(0, Number(e.target.value) || 0) })} /> days</label>
                <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={dec.fireOnce} onChange={(e) => setD({ fireOnce: e.target.checked })} /> Only once</label>
              </div></div>
              <div className="field"><label>AI likes it</label><div className="val"><input type="number" className="input" style={{ width: 80 }} min={0} value={dec.aiBase} onChange={(e) => setD({ aiBase: Math.max(0, Number(e.target.value) || 0) })} /><span className="muted" style={{ fontSize: 12 }}>0 = the AI never takes it</span></div></div>
              <div className="eyebrow">Shown when</div>
              <ScriptBuilder kind="trigger" value={dec.visible} placeholder="Always shown." onCommit={(v) => setD({ visible: v })} />
              <div className="eyebrow">Can be taken when</div>
              <ScriptBuilder kind="trigger" value={dec.available} placeholder="Always." onCommit={(v) => setD({ available: v })} />
              <div className="eyebrow">When taken</div>
              <ScriptBuilder kind="effect" value={dec.complete} placeholder="Nothing." onCommit={(v) => setD({ complete: v })} />
              {dec.daysRemove > 0 && (<>
                <div className="eyebrow">When the time is up</div>
                <ScriptBuilder kind="effect" value={dec.remove} placeholder="Nothing." onCommit={(v) => setD({ remove: v })} />
              </>)}
              <button className="btn primary" style={{ marginTop: 12 }} disabled={!editable || !nm.trim()} onClick={saveDec}>{isNew ? "Add to my mod" : "Save changes"}</button>
            </>
          )}
        </div>
      </div>
      {picking && <IconPicker kind={picking} current={(picking === CATEGORY_ICON ? cat?.icon : dec?.icon) ?? ""} suggestName={nm || "decision"} onPick={onPick} onClose={() => setPicking(null)} />}
    </div>
  );
}
