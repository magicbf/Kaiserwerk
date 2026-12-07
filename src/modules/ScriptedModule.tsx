// Scripted effects and triggers: build your own reusable pieces with blanks, then pick them from the menus
// of events, focuses and decisions like any other effect or condition.
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { EFFECTS_FILE, STARTERS, TRIGGERS_FILE, checkScripted, idProblem, paramProblem, parseScripted, scriptedFiles, usesOf, SCRIPTED_FILE, type Scripted, type ScriptedKind } from "../../shared/scripted";
import { ScriptBuilder } from "../components/ScriptBuilder";
import { modFilesUnder, useProject } from "../lib/project";

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export function ScriptedModule() {
  const p = useProject();
  const editable = !!p.mod;
  const savedText = p.current(SCRIPTED_FILE);
  const list = useMemo(() => parseScripted(savedText), [savedText]);
  const [sel, setSel] = useState<string | null>(null);
  const [d, setD] = useState<Scripted | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [paramText, setParamText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const open = (s: Scripted, fresh: boolean) => { setD(structuredClone(s)); setIsNew(fresh); setSel(s.id); setParamText(""); setMsg(null); };
  const startNew = (kind: ScriptedKind, starter?: Omit<Scripted, "id">) => {
    const base = starter ?? { kind, label: "", help: "", params: [], body: "" };
    open({ ...base, id: "" }, true);
  };
  const set = (patch: Partial<Scripted>) => setD((c) => (c ? { ...c, ...patch } : c));
  const taken = list.filter((x) => x.id !== sel || isNew).map((x) => x.id);
  const finalId = d ? (isNew ? (d.id || `kw_${slug(d.label)}`) : d.id) : "";
  const idErr = d ? idProblem(finalId, taken) : null;
  const problems = d ? checkScripted([{ ...d, id: finalId }]) : [];
  const files = modFilesUnder(p, "");
  const uses = d && !isNew ? usesOf(d.id, files) : [];

  const save = () => {
    if (!d || idErr || !editable) return;
    const item = { ...d, id: finalId, label: d.label.trim() || finalId };
    const next = [...list.filter((x) => x.id !== (isNew ? finalId : sel)), item].sort((a, b) => a.id.localeCompare(b.id));
    p.apply(`${isNew ? "Add" : "Change"} ${item.kind} ${item.id}`, scriptedFiles(next));
    setD(item); setSel(item.id); setIsNew(false);
    setMsg("Saved. It now appears in the menus of events, focuses and decisions under \"My scripted\".");
  };
  const remove = () => {
    if (!d) return;
    if (uses.length && !confirm(`${d.id} is used in ${uses.length} file(s). The game will complain if it is gone. Delete anyway?`)) return;
    p.apply(`Remove ${d.id}`, scriptedFiles(list.filter((x) => x.id !== d.id)));
    setD(null); setSel(null);
  };
  const addParam = () => {
    const name = paramText.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_");
    if (!d || !name || paramProblem(name) || d.params.includes(name)) return;
    set({ params: [...d.params, name] });
    setParamText("");
  };
  const group = (kind: ScriptedKind) => list.filter((x) => x.kind === kind);

  return (
    <div className="page wide">
      <div className="eyebrow">Content</div>
      <h2>Scripted effects &amp; triggers</h2>
      <p className="lead">Build a reusable piece once, for example "boost a country's industry", and use it anywhere you build effects or conditions by clicking. An effect <i>does</i> something. A trigger is a yes/no question.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "280px minmax(460px, 1fr)" }}>
        <div className="card">
          {(["effect", "trigger"] as const).map((k) => (
            <div key={k} style={{ marginBottom: 12 }}>
              <div className="row between"><h3>{k === "effect" ? "My effects" : "My triggers"}</h3><button className="btn primary sm" disabled={!editable} onClick={() => startNew(k)}><Plus size={13} /> New</button></div>
              <div className="charcountrylist">
                {group(k).map((x) => <button key={x.id} className={sel === x.id ? "on" : ""} onClick={() => open(x, false)}>{x.label || x.id} <span className="muted mono">{x.id}</span></button>)}
                {!group(k).length && <p className="muted">None yet.</p>}
              </div>
            </div>
          ))}
          <div className="eyebrow"><Sparkles size={12} /> Start from an example</div>
          <div className="pillrow">{STARTERS.map((s) => <button key={s.label} className="pill selectable" disabled={!editable} onClick={() => startNew(s.kind, s)} title={s.help}>{s.label}</button>)}</div>
        </div>

        <div className="card chared">
          {!d && (
            <div>
              <p className="muted">Pick a piece on the left, make a new one, or start from an example.</p>
              <ol className="muted" style={{ lineHeight: 1.7 }}>
                <li>Name it and say what it does.</li>
                <li>Add <b>blanks</b> if parts should change each time (like an amount). Then type <span className="mono">$NAME$</span> where the value goes.</li>
                <li>Build the inside with the buttons.</li>
                <li>Save. Use it from any "Add" menu under <b>My scripted</b>.</li>
              </ol>
            </div>
          )}
          {d && (
            <>
              <div className="row between">
                <h3>{isNew ? `New ${d.kind}` : d.label || d.id} <span className="muted mono" style={{ fontSize: 12 }}>{finalId}</span></h3>
                {!isNew && <button className="btn sm ghost" onClick={remove}><Trash2 size={13} /> Delete</button>}
              </div>
              <div className="field"><label>Name in menus</label><div className="val"><input className="input" value={d.label} placeholder={d.kind === "effect" ? "Boost industry" : "Is a major power"} onChange={(e) => set({ label: e.target.value })} /></div></div>
              <div className="field"><label>What it does</label><div className="val"><input className="input" value={d.help} placeholder="A note for yourself" onChange={(e) => set({ help: e.target.value })} /></div></div>
              <div className="field"><label>Game name</label><div className="val">
                <input className="input mono" value={isNew ? finalId : d.id} disabled={!isNew} onChange={(e) => set({ id: e.target.value })} />
                {idErr && <span className="bad">{idErr}</span>}
                {!isNew && <span className="muted">Fixed once saved, so everything that uses it keeps working.</span>}
              </div></div>
              <div className="field"><label>Blanks</label><div className="val">
                {d.params.map((x) => <span key={x} className="pill">{x}<button className="iconbtn" onClick={() => set({ params: d.params.filter((y) => y !== x) })}>×</button></span>)}
                <input className="input" style={{ width: 120 }} placeholder="AMOUNT" value={paramText} onChange={(e) => setParamText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addParam()} />
                <button className="btn sm" onClick={addParam}>Add blank</button>
              </div></div>
              {d.params.length > 0 && <p className="muted" style={{ fontSize: 12 }}>Type {d.params.map((x) => `$${x}$`).join(", ")} in a value box below. Each time you use this piece, you fill the blank in.</p>}

              <div className="eyebrow">{d.kind === "effect" ? "What happens" : "The question (all of these must be true)"}</div>
              <ScriptBuilder kind={d.kind} value={d.body} placeholder="Nothing yet. Press Add." onCommit={(v) => set({ body: v })} />

              {problems.map((x, i) => <div key={i} className={x.level === "error" ? "bad" : "warn"} style={{ fontSize: 12, marginTop: 4 }}>{x.level === "error" ? "Problem: " : "Note: "}{x.message}</div>)}
              {uses.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Used in: {uses.map((u) => u.split("/").slice(-1)[0]).join(", ")}</div>}
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn primary" disabled={!editable || !!idErr || problems.some((x) => x.level === "error")} onClick={save}>Save</button>
                {msg && <span className="muted">{msg}</span>}
              </div>
              <p className="muted" style={{ fontSize: 11 }}>Written to <span className="mono">{d.kind === "effect" ? EFFECTS_FILE : TRIGGERS_FILE}</span>.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
