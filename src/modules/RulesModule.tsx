// Game rules and balance: every number from the game's defines, searchable by topic, with the game's own note,
// the value your game has, and one-click +10%, -10%, x2 and reset. Changes become a small override file.
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DEFINES_DIR, OVERRIDE_FILE, humanise, idOf, matchTopic, nsLabel, parseDefines, parseOverrides, scaleRaw, TOPICS, writeOverrides, type Define } from "../../shared/defines";
import { api } from "../lib/api";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

const PAGE = 80;

export function RulesModule() {
  const game = useApp().settings.gamePath;
  const p = useProject();
  const editable = !!p.mod;
  const [defs, setDefs] = useState<Define[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [ns, setNs] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (!game) return;
    let live = true;
    (async () => {
      try {
        const files = (await api.gameListFiles(game, DEFINES_DIR)).filter((f) => f.endsWith(".lua")).sort();
        const all: Define[] = [];
        for (const f of files) if (!f.endsWith("kaiserwerk_defines.lua")) all.push(...parseDefines(await api.gameReadFile(game, f)));
        // a later file wins, as in the game
        const byId = new Map(all.map((d) => [idOf(d), d]));
        if (live) setDefs([...byId.values()]);
      } catch (e) {
        if (live) setErr(String(e));
      }
    })();
    return () => { live = false; };
  }, [game]);

  const over = useMemo(() => parseOverrides(p.current(OVERRIDE_FILE)), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const namespaces = useMemo(() => [...new Set((defs ?? []).map((d) => d.ns))].sort(), [defs]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const re = topic ? TOPICS.find((x) => x.label === topic)?.re : null;
    return (defs ?? []).filter((d) => (!ns || d.ns === ns) && (!re || matchTopic(d, re)) && (!onlyChanged || over.has(idOf(d))) && (!t || `${d.key} ${d.note} ${humanise(d.key)} ${d.ns}`.toLowerCase().includes(t)));
  }, [defs, q, topic, ns, onlyChanged, over]);

  const setValue = (d: Define, raw: string | null) => {
    const m = new Map(over);
    if (raw === null || raw === d.raw) m.delete(idOf(d));
    else m.set(idOf(d), raw);
    p.apply(raw === null ? `Reset ${d.key}` : `Change ${d.key}`, { [OVERRIDE_FILE]: writeOverrides(m) });
  };

  if (!game) return <div className="empty"><div className="inner"><h2>No game selected</h2><p>Pick your Hearts of Iron IV install under Game &amp; DLCs first.</p></div></div>;

  return (
    <div className="page wide">
      <div className="eyebrow">World</div>
      <h2>Game rules &amp; balance</h2>
      <p className="lead">Every number behind the game, read from your own install, so it matches your version and DLCs. Change what you like; only the numbers you touch are saved in your mod.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview). You can still browse.</p>}
      <div className="card">
        <div className="row">
          <Search size={14} />
          <input className="input" placeholder="Search by name or by what it does, for example &quot;factory&quot;, &quot;stability&quot;…" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
          <select className="input" style={{ width: "auto" }} value={ns} onChange={(e) => { setNs(e.target.value); setLimit(PAGE); }}>
            <option value="">All groups</option>
            {namespaces.map((n) => <option key={n} value={n}>{nsLabel(n)}</option>)}
          </select>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Only my changes ({over.size})</label>
        </div>
        <div className="pillrow" style={{ margin: "10px 0" }}>
          {TOPICS.map((t) => <button key={t.label} className={`pill selectable ${topic === t.label ? "on" : ""}`} onClick={() => { setTopic(topic === t.label ? null : t.label); setLimit(PAGE); }}>{t.label}</button>)}
        </div>
        {err && <div className="bad">{err}</div>}
        {!defs && !err && <div className="muted">Reading the game's defines…</div>}
        {defs && <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{shown.length.toLocaleString()} of {defs.length.toLocaleString()} rules</div>}
        <div className="ruleslist">
          {shown.slice(0, limit).map((d) => {
            const id = idOf(d);
            const cur = over.get(id) ?? d.raw;
            const changed = over.has(id);
            return (
              <div key={id} className={`rulerow ${changed ? "changed" : ""}`}>
                <div className="rulename">
                  <b>{humanise(d.key)}</b> <span className="muted" style={{ fontSize: 11 }}>{nsLabel(d.ns)}</span>
                  {d.note && <div className="muted" style={{ fontSize: 12 }}>{d.note}</div>}
                  <div className="muted mono" style={{ fontSize: 10 }}>{id}</div>
                </div>
                <div className="ruleedit">
                  {d.kind === "bool" ? (
                    <select className="input" disabled={!editable} value={cur} onChange={(e) => setValue(d, e.target.value)}><option value="true">yes</option><option value="false">no</option></select>
                  ) : (
                    <RuleInput value={cur.replace(/^"|"$/g, "")} disabled={!editable} numeric={d.kind === "number"} onCommit={(v) => setValue(d, d.kind === "string" ? `"${v.replace(/"/g, "")}"` : v)} />
                  )}
                  {d.kind === "number" && (
                    <>
                      <button className="btn sm" disabled={!editable} onClick={() => setValue(d, scaleRaw(cur, 0.9))}>−10%</button>
                      <button className="btn sm" disabled={!editable} onClick={() => setValue(d, scaleRaw(cur, 1.1))}>+10%</button>
                      <button className="btn sm" disabled={!editable} onClick={() => setValue(d, scaleRaw(cur, 2))}>×2</button>
                    </>
                  )}
                  <button className="btn sm ghost" disabled={!changed} onClick={() => setValue(d, null)}>Reset</button>
                  <span className="muted" style={{ fontSize: 11, minWidth: 90 }}>game: {d.raw.replace(/^"|"$/g, "")}</span>
                </div>
              </div>
            );
          })}
        </div>
        {shown.length > limit && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setLimit(limit + PAGE)}>Show more</button>}
      </div>
    </div>
  );
}

function RuleInput({ value, onCommit, disabled, numeric }: { value: string; onCommit: (v: string) => void; disabled: boolean; numeric: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const ok = !numeric || /^-?\d+(\.\d+)?$/.test(v);
  return (
    <input className={`input ${numeric ? "num" : ""}`} style={{ width: 130, borderColor: ok ? undefined : "#e0707a" }} disabled={disabled} value={v}
      onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && ok && onCommit(v)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
  );
}
