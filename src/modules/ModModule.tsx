import { Redo2, Save, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getBlock, getStr, items, parse } from "../../shared/script";
import { setItems, setValue } from "../../shared/edit";
import { ModSummary } from "../components/ModSummary";
import { ShareMod } from "../components/ShareMod";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

export function ModModule() {
  const { setModule, game } = useApp();
  const p = useProject();
  const desc = p.mod ? p.current("descriptor.mod") ?? "" : "";
  const b = parse(desc);
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [supported, setSupported] = useState("");
  const [tags, setTags] = useState("");

  useEffect(() => {
    setName(getStr(b, "name") ?? "");
    setVersion(getStr(b, "version") ?? "");
    setSupported(getStr(b, "supported_version") ?? "");
    setTags(items(getBlock(b, "tags")).join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desc]);

  if (!p.mod)
    return (
      <div className="empty">
        <div className="inner">
          <h2>No mod open</h2>
          <p>Create or open a mod first.</p>
          <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
        </div>
      </div>
    );

  const commit = () => {
    let t = desc;
    t = setValue(t, ["name"], name, true);
    t = setValue(t, ["version"], version, true);
    t = setValue(t, ["supported_version"], supported, true);
    const list = tags.split(",").map((x) => x.trim()).filter(Boolean).map((x) => `"${x.replace(/"/g, "")}"`);
    t = setItems(t, ["tags"], list);
    p.apply("Edit mod details", { "descriptor.mod": t });
  };

  const changes = [...p.pending.keys()].sort();
  return (
    <div className="page">
      <div className="eyebrow">Project</div>
      <h2>Mod &amp; export</h2>
      <p className="lead">
        Your mod lives in <span className="mono">{p.mod.path}</span>. Saving writes the changed files there and keeps the launcher's descriptor in step. Nothing is ever written to the
        game folder.
      </p>
      <div className="card" style={{ marginBottom: 14, maxWidth: 900 }}>
        <h3>What is in this mod</h3>
        <ModSummary />
      </div>
      <div className="cards">
        <div className="card">
          <h3>Mod details</h3>
          {[
            ["Name", name, setName],
            ["Version", version, setVersion],
            ["Game version", supported, setSupported],
            ["Tags", tags, setTags],
          ].map(([label, val, set]) => (
            <div className="field" key={label as string} style={{ gridTemplateColumns: "110px 1fr" }}>
              <label>{label as string}</label>
              <input className="input" value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value)} onBlur={commit} />
            </div>
          ))}
          <div className="muted" style={{ fontSize: 12 }}>
            Game version uses a wildcard like <span className="mono">1.20.*</span>. Your game is {game?.install.rawVersion ?? "unknown"}.
          </div>
        </div>
        <div className="card">
          <h3 style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ flex: 1 }}>Unsaved changes</span>
            <button className="btn sm ghost" disabled={!p.canUndo} onClick={p.undo} title={p.canUndo ? `Undo: ${p.canUndo}` : "Nothing to undo"}>
              <Undo2 size={13} />
            </button>
            <button className="btn sm ghost" disabled={!p.canRedo} onClick={p.redo} title={p.canRedo ? `Redo: ${p.canRedo}` : "Nothing to redo"}>
              <Redo2 size={13} />
            </button>
          </h3>
          {changes.length === 0 && <div className="muted">Everything is saved.</div>}
          <ul className="list">
            {changes.map((rel) => (
              <li key={rel}>
                <span className="mono" style={{ flex: 1, fontSize: 12 }}>{rel}</span>
                <span className={`pill ${p.pending.get(rel) === null ? "" : p.saved.has(rel) ? "gold" : "green"}`}>
                  {p.pending.get(rel) === null ? "removed" : p.saved.has(rel) ? "changed" : "new"}
                </span>
              </li>
            ))}
          </ul>
          <button className="btn primary" style={{ marginTop: 12 }} disabled={!p.dirty || p.saving} onClick={() => void p.save()}>
            <Save size={14} /> Save to mod folder
          </button>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Ctrl+S saves, Ctrl+Z undoes, Ctrl+Y redoes.</div>
        </div>
      </div>
      <ShareMod />
    </div>
  );
}
