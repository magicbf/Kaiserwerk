// Mod conflicts: compare your mod with the other mods of your playset and say, in plain words, what fights what.
import { AlertTriangle, CheckCircle2, Info, ScanSearch } from "lucide-react";
import { useMemo, useState } from "react";
import { findConflicts, type Conflict, type ModFiles } from "../../shared/conflicts";
import { api } from "../lib/api";
import { modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";

const norm = (s: string) => s.replace(/\\/g, "/").replace(/\/$/, "").toLowerCase();
const ICON = { error: AlertTriangle, warning: AlertTriangle, info: Info } as const;

export function ConflictsModule() {
  const { settings, game } = useApp();
  const p = useProject();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ conflicts: Conflict[]; scanned: string[]; skipped: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const [level, setLevel] = useState<"all" | "error" | "info">("all");
  const [ignored, setIgnored] = useState<Set<string>>(new Set());

  const others = useMemo(() => (game?.playset?.mods ?? []).filter((m) => m.enabled && m.path && (!p.mod || norm(m.path) !== norm(p.mod.path))).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)), [game, p.mod]);

  const scan = async () => {
    if (!settings.gamePath || !p.mod) return;
    setBusy(true); setErr(null); setDone(null);
    try {
      const mods: ModFiles[] = [];
      const skipped: string[] = [];
      for (const [i, m] of others.entries()) {
        setProgress(`Reading ${m.name} (${i + 1} of ${others.length})…`);
        try {
          const files = await api.modReadOther(settings.gamePath, m.path!);
          mods.push({ name: m.name, files: new Map(files.map((f) => [f.path, f.content])) });
        } catch {
          skipped.push(m.name);
        }
      }
      mods.push({ name: `${p.mod.name} (yours)`, files: modFilesUnder(p, "") });
      setProgress("Comparing…");
      await new Promise((r) => setTimeout(r, 20));
      setDone({ conflicts: findConflicts(mods), scanned: mods.map((m) => m.name), skipped });
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false); setProgress("");
    }
  };

  const mine = (c: Conflict) => c.mods.some((m) => m.endsWith("(yours)"));
  const shown = (done?.conflicts ?? []).filter((c) => !ignored.has(`${c.kind}|${c.what}`) && (level === "all" || (level === "error" ? c.level === "error" : c.level !== "error")));
  const yours = shown.filter(mine);
  const between = shown.filter((c) => !mine(c));

  if (!p.mod) return <div className="empty"><div className="inner"><h2>Mod conflicts</h2><p>Open or create a mod first. Then this page compares it with the other mods of your playset.</p></div></div>;

  const group = (title: string, list: Conflict[]) => list.length > 0 && (
    <>
      <div className="eyebrow">{title} ({list.length})</div>
      {list.slice(0, 200).map((c) => {
        const I = ICON[c.level];
        return (
          <div key={`${c.kind}|${c.what}`} className={`conflict ${c.level}`}>
            <I size={16} />
            <div style={{ flex: 1 }}>
              <div><b className="mono">{c.what}</b> <span className="pill">{c.kind === "file" ? "same file" : c.kind === "key" ? "same id" : "same words"}</span></div>
              <div>{c.detail}</div>
              <div className="muted" style={{ fontSize: 12 }}>What to do: {c.advice}</div>
            </div>
            <button className="btn sm ghost" onClick={() => setIgnored((s) => new Set(s).add(`${c.kind}|${c.what}`))}>Ignore</button>
          </div>
        );
      })}
      {list.length > 200 && <div className="muted">…and {list.length - 200} more.</div>}
    </>
  );

  return (
    <div className="page wide">
      <div className="eyebrow">Tools</div>
      <h2>Mod conflicts</h2>
      <p className="lead">Finds where your mod and the other mods in your playset want the same file, the same id or the same text, and tells you which one wins. Nothing in the other mods is changed.</p>
      <div className="card">
        <div className="row">
          <button className="btn primary" disabled={busy || !settings.gamePath} onClick={() => void scan()}><ScanSearch size={14} /> Scan my playset</button>
          <span className="muted">{game?.playset ? `${others.length} other enabled mod${others.length === 1 ? "" : "s"} in "${game.playset.name}"` : "No playset found, so only your mod is compared (nothing to find)."}</span>
        </div>
        {busy && <div className="muted" style={{ marginTop: 8 }}>{progress}</div>}
        {err && <div className="bad">{err}</div>}
        {done && (
          <>
            <div className="row" style={{ margin: "12px 0" }}>
              {done.conflicts.length === 0 ? <><CheckCircle2 size={18} /> <b>No conflicts found</b> across {done.scanned.length} mods.</> : <b>{done.conflicts.length} things to look at across {done.scanned.length} mods</b>}
              <select className="input" style={{ width: "auto", marginLeft: "auto" }} value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
                <option value="all">Everything</option><option value="error">Only real problems</option><option value="info">Only text differences</option>
              </select>
            </div>
            {done.skipped.length > 0 && <div className="warn" style={{ fontSize: 12 }}>Could not read: {done.skipped.join(", ")}.</div>}
            {group("Involving your mod", yours)}
            {group("Between other mods", between)}
            <p className="muted" style={{ fontSize: 12 }}>The order follows your launcher's list: a later mod wins. Your mod is treated as last. Change the order in the launcher.</p>
          </>
        )}
      </div>
    </div>
  );
}
