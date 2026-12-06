// National spirits: name, picture, and effects picked from the game's own modifier list.
import { ImageIcon, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { addEntry } from "../../shared/edit";
import { IDEAS_FILE, parseIdeas, removeIdea, upsertIdea, type Idea, type IdeaMod } from "../../shared/ideas";
import { locToText, parseLocLines, removeLocKey } from "../../shared/loc";
import { humanKey, isFactor, parseModifierDoc, type ModifierDef } from "../../shared/modifiers";
import { setLocKey } from "../../shared/stateEdit";
import { IconPicker, IDEA_ICON, type PickResult } from "../components/IconPicker";
import { api } from "../lib/api";
import { useCountryOps } from "../lib/countryOps";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";

const LOC_FILE = "localisation/english/replace/kaiserwerk_ideas_l_english.yml";
const IDEA_GFX = ["interface/ideas.gfx", "interface/kaiserwerk_ideas.gfx"];
// scopes that make sense for a national spirit
const SCOPES = new Set(["country", "politics", "army", "air", "naval", "peace", "aggressive", "defensive", "war_production", "autonomy", "intelligence_agency", "faction", "military_advancements"]);

export function IdeasModule() {
  const { settings, loadMap, map } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const world = useWorld();
  const ops = useCountryOps();
  useEffect(() => {
    if (!map) loadMap();
  }, [map, loadMap]);
  const editable = !!p.mod;

  const [defs, setDefs] = useState<ModifierDef[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Idea | null>(null);
  const [nm, setNm] = useState("");
  const [desc, setDesc] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  const [giveTo, setGiveTo] = useState("");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!game) return;
    api.gameReadFile(game, "documentation/modifiers_documentation.md").then((t) => {
      const d = parseModifierDoc(t).filter((m) => m.categories.some((c) => SCOPES.has(c)) || !m.categories.length);
      setDefs(d);
      api.locGet(game, "english", d.map((m) => `MODIFIER_${m.key.toUpperCase()}`)).then((got) => {
        const out: Record<string, string> = {};
        for (const m of d) {
          const v = got[`MODIFIER_${m.key.toUpperCase()}`];
          if (v) out[m.key] = locToText(v).replace(/§./g, "");
        }
        setLabels(out);
      }, () => {});
    }, () => setDefs([]));
  }, [game]);

  const ideas = useMemo(() => parseIdeas(p.current(IDEAS_FILE) ?? ""), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const modLoc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (id: string) => locToText(modLoc.get(id) ?? id);
  const pics = useSprites([...ideas, ...(draft ? [draft] : [])].map((i) => (i.picture ? `GFX_idea_${i.picture}` : "")).filter(Boolean), IDEA_GFX);
  const label = (k: string) => labels[k] ?? humanKey(k);
  const byKey = useMemo(() => new Map(defs.map((d) => [d.key, d])), [defs]);

  const open = (i: Idea, fresh: boolean) => {
    setDraft(structuredClone(i));
    setNm(fresh ? "" : nameOf(i.id));
    setDesc(fresh ? "" : locToText(modLoc.get(`${i.id}_desc`) ?? ""));
    setIsNew(fresh);
    setExtra({});
    setSel(i.id);
    setNote(null);
  };
  const startNew = () => open({ id: "KW_new_spirit", picture: "", modifiers: [], tag: "" }, true);

  const idFor = (name: string) => {
    const base = "KW_" + (name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "spirit");
    const taken = new Set(ideas.map((i) => i.id));
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
    return id;
  };

  const save = () => {
    if (!draft || !editable) return;
    const idea = isNew ? { ...draft, id: idFor(nm) } : draft;
    let loc = setLocKey(p.current(LOC_FILE) ?? "", "english", idea.id, nm.trim() || idea.id);
    loc = desc.trim() ? setLocKey(loc, "english", `${idea.id}_desc`, desc.trim()) : removeLocKey(loc, `${idea.id}_desc`);
    p.apply(`${isNew ? "Add" : "Change"} national spirit ${nm}`, { ...extra, [IDEAS_FILE]: upsertIdea(p.current(IDEAS_FILE) ?? "", idea), [LOC_FILE]: loc });
    setDraft(idea);
    setIsNew(false);
    setSel(idea.id);
    setExtra({});
  };
  const remove = (id: string) => {
    p.apply(`Remove national spirit ${id}`, { [IDEAS_FILE]: removeIdea(p.current(IDEAS_FILE) ?? "", id), [LOC_FILE]: removeLocKey(removeLocKey(p.current(LOC_FILE) ?? "", id), `${id}_desc`) });
    setDraft(null);
    setSel(null);
  };

  const give = async () => {
    if (!draft || isNew || !giveTo) return;
    const tag = giveTo.trim().toUpperCase();
    const f = await ops.historyFile(tag);
    if (!f) return setNote(`No history file found for ${tag}.`);
    await ops.editHistory(f, `Give ${draft.id} to ${tag} at the start`, (t) => (new RegExp(String.raw`add_ideas\s*=\s*${draft.id}\b`).test(t) ? t : addEntry(t, [], "add_ideas", draft.id)));
    setNote(`${tag} now starts with it.`);
  };

  const onPick = (r: PickResult) => {
    setPicking(false);
    if (!draft) return;
    setDraft({ ...draft, picture: r.name.replace(/^GFX_idea_/, "") });
    setExtra((e) => ({ ...e, ...r.files }));
  };
  const set = (patch: Partial<Idea>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setMod = (i: number, m: IdeaMod) => draft && set({ modifiers: draft.modifiers.map((x, k) => (k === i ? m : x)) });
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return defs.filter((d) => d.key.includes(t.replace(/\s+/g, "_")) || (labels[d.key] ?? "").toLowerCase().includes(t)).slice(0, 12);
  }, [q, defs, labels]);

  return (
    <div className="page wide">
      <div className="eyebrow">Content</div>
      <h2>Ideas &amp; national spirits</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "260px minmax(380px, 1fr)" }}>
        <div className="card">
          <div className="row between">
            <h3>Your spirits</h3>
            <button className="btn primary sm" disabled={!editable} onClick={startNew}><Plus size={13} /> New</button>
          </div>
          <div className="charcountrylist">
            {ideas.map((i) => (
              <button key={i.id} className={sel === i.id ? "on" : ""} onClick={() => open(i, false)}>
                <span className="ideapic">{pics.get(`GFX_idea_${i.picture}`) ? <img src={pics.get(`GFX_idea_${i.picture}`)} alt="" /> : null}</span>
                {nameOf(i.id)}
              </button>
            ))}
            {!ideas.length && <p className="muted">None yet.</p>}
          </div>
        </div>

        <div className="card chared">
          {!draft && <p className="muted">Pick a spirit or make a new one.</p>}
          {draft && (
            <>
              <div className="row between">
                <h3>{isNew ? "New national spirit" : nameOf(draft.id)}</h3>
                {!isNew && <button className="btn sm ghost" onClick={() => remove(draft.id)}><Trash2 size={13} /> Delete</button>}
              </div>
              <div className="charhead">
                <span className="charpic" style={{ width: 60, height: 68 }}>{pics.get(`GFX_idea_${draft.picture}`) ? <img src={pics.get(`GFX_idea_${draft.picture}`)} alt="" /> : <ImageIcon size={22} />}</span>
                <div style={{ flex: 1 }}>
                  <div className="field"><label>Name</label><div className="val"><input className="input" value={nm} onChange={(e) => setNm(e.target.value)} placeholder="Industrial Awakening" /></div></div>
                  <div className="field"><label>Text</label><div className="val"><textarea className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What it stands for" /></div></div>
                  <button className="btn sm" onClick={() => setPicking(true)}><ImageIcon size={13} /> {draft.picture ? "Change picture" : "Choose a picture"}</button>
                </div>
              </div>
              <div className="field"><label>Only for</label><div className="val">
                <input className="input" style={{ width: 90 }} placeholder="any" list="kw-tags" value={draft.tag} onChange={(e) => set({ tag: e.target.value.toUpperCase().slice(0, 3) })} />
                <datalist id="kw-tags">{world?.countries.map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
                <span className="muted" style={{ fontSize: 12 }}>leave empty for any country</span>
              </div></div>

              <div className="eyebrow">Effects</div>
              {draft.modifiers.map((m, i) => {
                const d = byKey.get(m.key);
                const pct = typeof m.value === "number" && isFactor(m.key);
                return (
                  <div key={m.key + i} className="modrow">
                    <span className="modname" title={m.key}>{label(m.key)}</span>
                    {typeof m.value === "boolean" ? (
                      <select className="input" style={{ width: 90 }} value={m.value ? "yes" : "no"} onChange={(e) => setMod(i, { key: m.key, value: e.target.value === "yes" })}><option>yes</option><option>no</option></select>
                    ) : (
                      <>
                        <input type="number" className="input" style={{ width: 100 }} step={pct ? 1 : d && d.decimals ? Math.pow(10, -Math.min(2, d.decimals)) : 1}
                          value={pct ? Math.round((m.value as number) * 1000) / 10 : m.value}
                          onChange={(e) => setMod(i, { key: m.key, value: pct ? Number(e.target.value) / 100 : Number(e.target.value) })} />
                        {pct && <span className="muted">%</span>}
                      </>
                    )}
                    <button className="iconbtn" onClick={() => set({ modifiers: draft.modifiers.filter((_, k) => k !== i) })} aria-label="Remove"><X size={13} /></button>
                  </div>
                );
              })}
              <div className="modadd">
                <input className="input" placeholder={`Add an effect: search ${defs.length} modifiers (try "factory", "attack", "stability")`} value={q} onChange={(e) => setQ(e.target.value)} />
                {!!hits.length && (
                  <div className="modhits">
                    {hits.map((d) => (
                      <button key={d.key} onClick={() => { set({ modifiers: [...draft.modifiers, { key: d.key, value: d.kind === "bool" ? true : isFactor(d.key) ? 0.1 : 1 }] }); setQ(""); }}>
                        {label(d.key)} <span className="muted mono">{d.key}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button className="btn primary" style={{ marginTop: 14 }} disabled={!editable || !nm.trim()} onClick={save}>{isNew ? "Add to my mod" : "Save changes"}</button>

              {!isNew && (
                <div className="field" style={{ marginTop: 14 }}><label>Give to a country at the start</label><div className="val">
                  <input className="input" style={{ width: 90 }} placeholder="TAG" list="kw-tags" value={giveTo} onChange={(e) => setGiveTo(e.target.value.toUpperCase().slice(0, 3))} />
                  <button className="btn sm" disabled={!giveTo} onClick={() => void give()}>Give</button>
                  {note && <span className="muted" style={{ fontSize: 12 }}>{note}</span>}
                </div></div>
              )}
              {!isNew && <p className="muted" style={{ fontSize: 12 }}>You can also hand it out from a focus: add the effect "Add idea" to a focus reward.</p>}
            </>
          )}
        </div>
      </div>
      {picking && <IconPicker kind={IDEA_ICON} current={draft?.picture ? `GFX_idea_${draft.picture}` : ""} suggestName={nm || "spirit"} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  );
}
