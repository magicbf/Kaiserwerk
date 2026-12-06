import { FolderOpen, Plus, Save, X } from "lucide-react";
import { useState } from "react";
import { ModSummary } from "../components/ModSummary";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

const TAGS = ["Alternative History", "Map", "National Focuses", "Gameplay", "Historical", "Balance", "Events", "Technologies", "Graphics", "Translation", "Fixes"];

const norm = (p: string) => p.replace(/\//g, "\\").toLowerCase().replace(/\\+$/, "");

export function OverviewModule() {
  const { game, setModule } = useApp();
  const project = useProject();
  const [name, setName] = useState("");
  const [tags, setTags] = useState<string[]>(["Alternative History"]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Only mods that live in the Documents mod folder can be opened for editing.
  const local = (game?.localMods ?? []).filter((m) => m.path && norm(m.path).startsWith(norm(game!.modDir) + "\\"));

  const create = async () => {
    setErr(null);
    setBusy(true);
    try {
      await project.create(name.trim(), tags);
      setName("");
    } catch (e) {
      setErr(String(e).replace(/^Error: /, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="eyebrow">Project</div>
      <h2>Overview</h2>
      <p className="lead">
        Create a new mod or open one from your mod folder. Kaiserwerk saves only into that mod's own folder in Documents, never into the game.
      </p>

      {project.mod && (
        <div className="card" style={{ marginBottom: 14, maxWidth: 900 }}>
          <div className="eyebrow">Open mod</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h3 className="display" style={{ fontSize: 22, margin: 0, flex: 1 }}>{project.mod.name}</h3>
            <button className="btn" onClick={() => setModule("states")}>Edit states</button>
            <button className="btn" onClick={() => setModule("mod-export")}>Mod settings</button>
            <button className="btn primary" disabled={!project.dirty || project.saving} onClick={() => void project.save()}>
              <Save size={14} /> Save{project.dirty ? ` (${project.pending.size})` : ""}
            </button>
            <button className="btn ghost" onClick={project.close} title="Close mod">
              <X size={14} />
            </button>
          </div>
          <div className="muted mono" style={{ fontSize: 11, marginTop: 6 }}>{project.mod.path}</div>
          <ModSummary />
          <div className="muted" style={{ marginTop: 8 }}>
            {project.saved.size} files saved · {project.dirty ? `${project.pending.size} unsaved changes` : "all changes saved"}
            {project.lastSaved && ` · last saved ${project.lastSaved.toLocaleTimeString()}`}
          </div>
        </div>
      )}
      {project.error && <div className="notice">{project.error}</div>}

      <div className="cards">
        <div className="card">
          <h3>New mod</h3>
          <div className="field" style={{ gridTemplateColumns: "90px 1fr" }}>
            <label>Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Der Grosse Krieg" onKeyDown={(e) => e.key === "Enter" && name.trim() && void create()} />
          </div>
          <div className="field" style={{ gridTemplateColumns: "90px 1fr", alignItems: "start" }}>
            <label style={{ paddingTop: 4 }}>Tags</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {TAGS.map((t) => (
                <button key={t} className={`pill selectable ${tags.includes(t) ? "gold" : ""}`} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <button className="btn primary" disabled={!name.trim() || busy || !game} onClick={() => void create()}>
            <Plus size={14} /> Create mod
          </button>
          {err && <div style={{ color: "var(--kw-state-warning)", marginTop: 8 }}>{err}</div>}
          {game && <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>Creates a folder and descriptor in {game.modDir}</div>}
        </div>

        <div className="card">
          <h3>Your mods</h3>
          {local.length === 0 && <div className="muted">No mods in your mod folder yet.</div>}
          <ul className="list">
            {local.map((m) => {
              const isOpen = project.mod && norm(project.mod.path) === norm(m.path!);
              return (
                <li key={m.descriptor ?? m.name}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div>{m.name}</div>
                    <div className="muted mono" style={{ fontSize: 11 }}>{m.supportedVersion ? `game ${m.supportedVersion}` : ""}</div>
                  </div>
                  {isOpen ? (
                    <span className="pill gold">open</span>
                  ) : (
                    <button className="btn sm" disabled={project.loading} onClick={() => void project.open({ name: m.name, path: m.path!.replace(/\//g, "\\") })}>
                      <FolderOpen size={13} /> Open
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
