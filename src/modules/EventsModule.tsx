// Events: pop-ups with a picture, text and options. Conditions and effects are built from lists.
import { ImageIcon, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EVENTS_FILE, EVENT_KINDS, nextEventId, optionKey, parseEvents, removeEvent, upsertEvent, type EventKind, type GameEvent } from "../../shared/events";
import { locToText, parseLocLines, removeLocKey } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import { EVENT_PICTURE, IconPicker, type PickResult } from "../components/IconPicker";
import { ScriptBuilder } from "../components/ScriptBuilder";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";

const LOC_FILE = "localisation/english/replace/kaiserwerk_events_l_english.yml";
const isoOf = (d: string) => { const [y, m, dd] = d.split(".").map(Number); return `${String(y || 1936).padStart(4, "0")}-${String(m || 1).padStart(2, "0")}-${String(dd || 1).padStart(2, "0")}`; };
const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${y}.${m}.${d}`; };
const PIC_GFX = ["interface/eventpictures.gfx", "interface/kaiserwerk_eventpictures.gfx"];

export function EventsModule() {
  const { settings, loadMap, map } = useApp();
  const p = useProject();
  useEffect(() => {
    if (!map) loadMap();
  }, [map, loadMap]);
  void settings;
  const editable = !!p.mod;
  const events = useMemo(() => parseEvents(p.current(EVENTS_FILE) ?? ""), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const modLoc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = (k: string) => locToText(modLoc.get(k) ?? "");

  const [sel, setSel] = useState<string | null>(null);
  const [d, setD] = useState<GameEvent | null>(null);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const [isNew, setIsNew] = useState(false);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState(false);

  const pics = useSprites([...events, ...(d ? [d] : [])].map((e) => e.picture).filter(Boolean), PIC_GFX);

  const open = (e: GameEvent, fresh: boolean) => {
    setD(structuredClone(e));
    setTitle(fresh ? "" : text(`${e.id}.t`));
    setDesc(fresh ? "" : text(`${e.id}.d`));
    setNames(e.options.map((_, i) => (fresh ? "OK" : text(optionKey(e.id, i)) || "OK")));
    setIsNew(fresh);
    setExtra({});
    setSel(e.id);
  };
  const startNew = () => open({ id: nextEventId(events), kind: "country_event", picture: "", triggeredOnly: true, mtthDays: 30, fireOnce: true, hidden: false, onDate: "", onlyFor: "", trigger: "", immediate: "", options: [""] }, true);

  const set = (patch: Partial<GameEvent>) => setD((c) => (c ? { ...c, ...patch } : c));
  const save = () => {
    if (!d || !editable) return;
    let loc = p.current(LOC_FILE) ?? "";
    loc = setLocKey(loc, "english", `${d.id}.t`, title.trim() || d.id);
    loc = setLocKey(loc, "english", `${d.id}.d`, desc.trim() || " ");
    d.options.forEach((_, i) => (loc = setLocKey(loc, "english", optionKey(d.id, i), (names[i] ?? "OK").trim() || "OK")));
    p.apply(`${isNew ? "Add" : "Change"} event ${title || d.id}`, { ...extra, [EVENTS_FILE]: upsertEvent(p.current(EVENTS_FILE) ?? "", d), [LOC_FILE]: loc });
    setIsNew(false);
    setExtra({});
  };
  const remove = (e: GameEvent) => {
    let loc = p.current(LOC_FILE) ?? "";
    for (const k of [`${e.id}.t`, `${e.id}.d`, ...e.options.map((_, i) => optionKey(e.id, i))]) loc = removeLocKey(loc, k);
    p.apply(`Remove event ${e.id}`, { [EVENTS_FILE]: removeEvent(p.current(EVENTS_FILE) ?? "", e.id), [LOC_FILE]: loc });
    setD(null);
    setSel(null);
  };
  const onPick = (r: PickResult) => {
    setPicking(false);
    set({ picture: r.name });
    setExtra((x) => ({ ...x, ...r.files }));
  };
  const sugg = { event: events.map((e) => e.id) };
  void settings;

  return (
    <div className="page wide">
      <div className="eyebrow">Content</div>
      <h2>Events</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "260px minmax(420px, 1fr)" }}>
        <div className="card">
          <div className="row between"><h3>Your events</h3><button className="btn primary sm" disabled={!editable} onClick={startNew}><Plus size={13} /> New</button></div>
          <div className="charcountrylist">
            {events.map((e) => (
              <button key={e.id} className={sel === e.id ? "on" : ""} onClick={() => open(e, false)}>
                {text(`${e.id}.t`) || e.id} <span className="muted mono">{e.id.replace("kaiserwerk.", "#")}</span>
              </button>
            ))}
            {!events.length && <p className="muted">None yet.</p>}
          </div>
        </div>

        <div className="card chared">
          {!d && <p className="muted">Pick an event or make a new one.</p>}
          {d && (
            <>
              <div className="row between">
                <h3>{isNew ? "New event" : title || d.id} <span className="muted mono" style={{ fontSize: 12 }}>{d.id}</span></h3>
                {!isNew && <button className="btn sm ghost" onClick={() => remove(d)}><Trash2 size={13} /> Delete</button>}
              </div>
              <div className="field"><label>Type</label><div className="val">
                <select className="input" value={d.kind} onChange={(e) => set({ kind: e.target.value as EventKind })}>{EVENT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
              </div></div>
              <div className="field"><label>Title</label><div className="val"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A Quiet Revolution" /></div></div>
              <div className="field"><label>Text</label><div className="val"><textarea className="input" rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What the player reads" /></div></div>
              <div className="field"><label>Picture</label><div className="val">
                <span className="evpic">{pics.get(d.picture) ? <img src={pics.get(d.picture)} alt="" /> : <ImageIcon size={22} />}</span>
                <button className="btn sm" onClick={() => setPicking(true)}>{d.picture ? "Change picture" : "Choose a picture"}</button>
              </div></div>
              <div className="eventpreview">
                <div className="evp-pic">{pics.get(d.picture) ? <img src={pics.get(d.picture)} alt="" /> : <ImageIcon size={26} />}</div>
                <div className="evp-title">{title || "Event title"}</div>
                <div className="evp-text">{desc || "The text of the event, as the player reads it."}</div>
                {d.options.map((_, i) => <div key={i} className="evp-btn">{names[i] || "OK"}</div>)}
              </div>
              <div className="field"><label>When it fires</label><div className="val">
                <select className="input" style={{ width: "auto" }} value={d.triggeredOnly ? "t" : d.onDate ? "d" : "r"} onChange={(e) => {
                  const v = e.target.value;
                  if (v === "t") set({ triggeredOnly: true, onDate: "" });
                  else if (v === "d") set({ triggeredOnly: false, onDate: d.onDate || "1939.9.1", fireOnce: true });
                  else set({ triggeredOnly: false, onDate: "" });
                }}>
                  <option value="t">Only when something fires it (focus, decision, another event)</option>
                  <option value="d">On a chosen date</option>
                  <option value="r">By itself, at random once its conditions are true</option>
                </select>
                {!d.triggeredOnly && !d.onDate && <>about every <input type="number" className="input" style={{ width: 70 }} min={1} value={d.mtthDays} onChange={(e) => set({ mtthDays: Math.max(1, Number(e.target.value) || 1) })} /> days</>}
                {!d.triggeredOnly && d.onDate && <input type="date" className="input" style={{ width: 160 }} value={isoOf(d.onDate)} onChange={(e) => e.target.value && set({ onDate: fromIso(e.target.value) })} />}
              </div></div>
              {!d.triggeredOnly && (
                <div className="field"><label>For which country</label><div className="val">
                  <input className="input" style={{ width: 90 }} list="kw-tags" maxLength={3} placeholder="Anyone" value={d.onlyFor} onChange={(e) => set({ onlyFor: e.target.value.toUpperCase() })} />
                  <span className="muted">leave empty to fire for every country whose conditions below are true</span>
                </div></div>
              )}
              <div className="field"><label>Options</label><div className="val">
                <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={d.fireOnce} onChange={(e) => set({ fireOnce: e.target.checked })} /> Only once</label>
                <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={d.hidden} onChange={(e) => set({ hidden: e.target.checked })} /> Hidden (no pop-up, effects only)</label>
              </div></div>

              <div className="eyebrow">Only if</div>
              <ScriptBuilder kind="trigger" suggestions={sugg} value={d.trigger} placeholder="Always." onCommit={(v) => set({ trigger: v })} />
              <div className="eyebrow">Happens immediately</div>
              <ScriptBuilder kind="effect" suggestions={sugg} value={d.immediate} placeholder="Nothing." onCommit={(v) => set({ immediate: v })} />

              <div className="eyebrow">Choices</div>
              {d.options.map((o, i) => (
                <div key={i} className="evopt">
                  <div className="row">
                    <input className="input" value={names[i] ?? ""} placeholder="Button text" onChange={(e) => setNames((n) => n.map((x, k) => (k === i ? e.target.value : x)))} />
                    {d.options.length > 1 && <button className="iconbtn" aria-label="Remove choice" onClick={() => { set({ options: d.options.filter((_, k) => k !== i) }); setNames((n) => n.filter((_, k) => k !== i)); }}><X size={13} /></button>}
                  </div>
                  <ScriptBuilder kind="effect" suggestions={sugg} value={o} placeholder="No effect." onCommit={(v) => set({ options: d.options.map((x, k) => (k === i ? v : x)) })} />
                </div>
              ))}
              <button className="btn sm" onClick={() => { set({ options: [...d.options, ""] }); setNames((n) => [...n, "OK"]); }}><Plus size={13} /> Add a choice</button>

              <button className="btn primary" style={{ display: "block", marginTop: 14 }} disabled={!editable || !title.trim()} onClick={save}>{isNew ? "Add to my mod" : "Save changes"}</button>
              <p className="muted" style={{ fontSize: 12 }}>To fire it, use the effect "Fire an event" in a focus reward, decision or another event's choice.</p>
            </>
          )}
        </div>
      </div>
      <datalist id="kw-tags">{(map?.meta.countries ?? []).map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
      {picking && <IconPicker kind={EVENT_PICTURE} current={d?.picture ?? ""} suggestName={title || "event"} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  );
}
