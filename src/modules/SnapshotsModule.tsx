// Snapshots: save the whole mod under a name, see what changed since, and go back with one click.
import { Camera, GitCompare, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { SNAP_DIR, diffFiles, lineDiff, makeSnapshot, parseSnapshot, restoreChanges, snapFile, type Snapshot } from "../../shared/snapshots";
import { modFilesUnder, useProject } from "../lib/project";

const NOW = "__now__";
const fmt = (iso: string) => new Date(iso).toLocaleString();

export function SnapshotsModule() {
  const p = useProject();
  const [name, setName] = useState("");
  const [a, setA] = useState<string>("");
  const [b, setB] = useState<string>(NOW);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const all = modFilesUnder(p, "");
  const snaps = useMemo(() => {
    const list: Snapshot[] = [];
    for (const [rel, t] of all) if (rel.startsWith(SNAP_DIR)) { const s = parseSnapshot(t); if (s) list.push(s); }
    return list.sort((x, y) => y.at.localeCompare(x.at));
  }, [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const files = (id: string): Record<string, string> => (id === NOW ? Object.fromEntries([...all].filter(([r]) => !r.startsWith(SNAP_DIR))) : snaps.find((s) => s.id === id)?.files ?? {});
  const left = a || snaps[0]?.id || "";
  const changes = useMemo(() => (left ? diffFiles(files(left), files(b)) : []), [left, b, snaps, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p.mod) return <div className="empty"><div className="inner"><h2>Snapshots</h2><p>Open or create a mod first.</p></div></div>;

  const take = () => {
    const id = `s${Date.now().toString(36)}`;
    const snap = makeSnapshot(id, name.trim() || `Snapshot ${snaps.length + 1}`, new Date().toISOString(), all);
    p.apply(`Snapshot ${snap.name}`, { [snapFile(id)]: JSON.stringify(snap) });
    setName(""); setA(id);
    setMsg(`Saved "${snap.name}": ${Object.keys(snap.files).length} files${snap.skipped.length ? `, ${snap.skipped.length} large files left out (${snap.skipped.slice(0, 3).join(", ")})` : ""}.`);
  };
  const restore = (s: Snapshot) => {
    if (!confirm(`Put the whole mod back to "${s.name}"? Your changes since then are replaced. You can undo this with Ctrl+Z, and your other snapshots are kept.`)) return;
    const ch = restoreChanges(s, new Map(all));
    p.apply(`Restore snapshot ${s.name}`, ch);
    setMsg(`Restored "${s.name}" (${Object.keys(ch).length} files changed). Press Ctrl+Z to undo.`);
  };
  const del = (s: Snapshot) => p.apply(`Delete snapshot ${s.name}`, { [snapFile(s.id)]: null });
  const sel = (v: string, on: (x: string) => void) => (
    <select className="input" style={{ width: "auto" }} value={v} onChange={(e) => on(e.target.value)}>
      {snaps.map((s) => <option key={s.id} value={s.id}>{s.name} ({fmt(s.at)})</option>)}
      <option value={NOW}>Now (current mod)</option>
    </select>
  );
  const diffOf = (rel: string) => lineDiff(files(left)[rel] ?? "", files(b)[rel] ?? "").filter((l, i, arr) => l.t !== " " || arr.slice(Math.max(0, i - 2), i + 3).some((x) => x.t !== " "));

  return (
    <div className="page wide">
      <div className="eyebrow">Project</div>
      <h2>Snapshots</h2>
      <p className="lead">Save the whole mod under a name before a big change. Compare any two moments, and go back with one click.</p>
      <div className="card">
        <div className="row">
          <input className="input" placeholder="Name, e.g. Before the new focus tree" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && take()} />
          <button className="btn primary" onClick={take}><Camera size={14} /> Save snapshot</button>
        </div>
        {msg && <div className="muted" style={{ marginTop: 6 }}>{msg}</div>}
        <div className="eyebrow">Your snapshots ({snaps.length})</div>
        {snaps.map((s) => (
          <div key={s.id} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--kw-line)" }}>
            <div><b>{s.name}</b> <span className="muted">{fmt(s.at)} · {Object.keys(s.files).length} files</span></div>
            <div className="row">
              <button className="btn sm" onClick={() => { setA(s.id); setB(NOW); }}><GitCompare size={12} /> Compare with now</button>
              <button className="btn sm" onClick={() => restore(s)}><RotateCcw size={12} /> Restore</button>
              <button className="iconbtn" onClick={() => del(s)}><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
        {!snaps.length && <p className="muted">None yet. A snapshot is a good habit before bigger changes. Note: a snapshot stores the mod's files inside the mod folder, so the first one can be large if you have many pictures; files over 3 MB (such as map images) are left out.</p>}
      </div>

      {snaps.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row"><b>Compare</b>{sel(left, setA)}<span className="muted">with</span>{sel(b, setB)}</div>
          <div className="muted" style={{ margin: "8px 0" }}>{changes.length ? `${changes.length} files differ` : "No differences."}</div>
          {changes.map((c) => (
            <div key={c.rel}>
              <button className="sb-item" onClick={() => setOpen(open === c.rel ? null : c.rel)}>
                <span className={c.kind === "added" ? "good" : c.kind === "removed" ? "bad" : "warn"}>{c.kind}</span> <span className="mono">{c.rel}</span> <span className="muted">+{c.added} −{c.removed}</span>
              </button>
              {open === c.rel && (
                <pre className="diffbox mono">{diffOf(c.rel).slice(0, 300).map((l, i) => <div key={i} className={l.t === "+" ? "dplus" : l.t === "-" ? "dminus" : ""}>{l.t} {l.s}</div>)}</pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
