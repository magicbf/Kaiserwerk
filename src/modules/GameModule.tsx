import { CircleAlert, FolderOpen, Lock, RefreshCw } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { useApp } from "../lib/store";

const SOURCE_LABEL: Record<string, string> = {
  steam: "Steam",
  gog: "GOG",
  msstore: "Microsoft Store / Game Pass",
  paradox: "Paradox launcher",
  manual: "Chosen by you",
  env: "KW_GAME_DIR",
};

export function GameModule() {
  const { installs, detecting, redetect, detectLog, settings, setSettings, game, gameError } = useApp();
  const [pickErr, setPickErr] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);

  const pick = async () => {
    setPickErr(null);
    const dir = await api.pickFolder("Choose your Hearts of Iron IV folder (the one with hoi4.exe)");
    if (!dir) return;
    if (!(await api.validateGameDir(dir))) {
      setPickErr("That folder has no hoi4.exe and map files. Pick the game's install folder.");
      return;
    }
    setSettings({ manualPaths: [...new Set([...settings.manualPaths, dir])], gamePath: dir });
  };

  return (
    <div className="page">
      <div className="eyebrow">Project</div>
      <h2>Game &amp; DLCs</h2>
      <p className="lead">
        Kaiserwerk finds Hearts of Iron IV wherever it is installed and reads your version, DLCs and playset. The game folder is only ever read. Mods are written to your
        Documents mod folder when you export.
      </p>

      <div className="notice">
        <Lock size={16} />
        <span>
          Game files are read only. Kaiserwerk never writes inside the install folder.
          {game && (
            <>
              {" "}
              Exports go to <span className="mono">{game.modDir}</span>.
            </>
          )}
        </span>
      </div>

      <div className="cards">
        <div className="card">
          <h3 style={{ display: "flex", alignItems: "center" }}>
            <span style={{ flex: 1 }}>Installs found</span>
            <button className="btn sm ghost" onClick={() => void redetect()} disabled={detecting}>
              <RefreshCw size={13} /> Scan again
            </button>
          </h3>
          {detecting && <div className="muted">Scanning Steam libraries, GOG, Xbox app folders and the Paradox launcher…</div>}
          {!detecting && installs.length === 0 && (
            <div className="muted" style={{ marginBottom: 10 }}>
              No install found automatically. Pick the folder that contains hoi4.exe.
            </div>
          )}
          <ul className="list">
            {installs.map((i) => (
              <li key={i.path}>
                <input type="radio" name="install" checked={settings.gamePath === i.path} onChange={() => setSettings({ gamePath: i.path })} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>
                    {SOURCE_LABEL[i.source] ?? i.source} <span className="pill gold">{i.rawVersion ?? "unknown version"}</span>
                  </div>
                  <div className="muted mono" style={{ fontSize: 11, overflowWrap: "anywhere" }}>{i.path}</div>
                </div>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
            <button className="btn sm" onClick={() => void pick()}>
              <FolderOpen size={13} /> Choose folder…
            </button>
            <button className="btn sm ghost" onClick={() => setShowLog(!showLog)}>
              {showLog ? "Hide" : "Show"} where I looked
            </button>
          </div>
          {pickErr && (
            <div className="muted" style={{ color: "var(--kw-state-warning)", marginTop: 8 }}>
              <CircleAlert size={13} /> {pickErr}
            </div>
          )}
          {showLog && (
            <pre className="mono muted" style={{ fontSize: 11, whiteSpace: "pre-wrap", marginTop: 10 }}>
              {detectLog.join("\n")}
            </pre>
          )}
        </div>

        {game && (
          <div className="card">
            <h3>Version</h3>
            <dl className="kv">
              <dt>Game</dt>
              <dd>{game.install.versionName ?? "Unknown"}</dd>
              <dt>Version</dt>
              <dd className="mono">{game.install.rawVersion ?? "?"}</dd>
              <dt>Store</dt>
              <dd>{game.install.platform ?? "?"}</dd>
              <dt>Provinces</dt>
              <dd className="mono">{game.counts.provinces.toLocaleString()}</dd>
              <dt>States</dt>
              <dd className="mono">{game.counts.states.toLocaleString()}</dd>
              <dt>Focus tree files</dt>
              <dd className="mono">{game.counts.focusTrees}</dd>
              <dt>User folder</dt>
              <dd className="mono" style={{ fontSize: 11 }}>{game.documentsDir}</dd>
            </dl>
          </div>
        )}
        {gameError && (
          <div className="card">
            <h3>Could not read this install</h3>
            <div className="mono muted">{gameError}</div>
          </div>
        )}

        {game && (
          <div className="card">
            <h3>
              DLCs <span className="pill green">{game.dlcs.length - game.disabledDlcs.length} active</span>
            </h3>
            <ul className="list">
              {game.dlcs.map((d) => (
                <li key={d.folder}>
                  <span style={{ flex: 1 }}>{d.name}</span>
                  {d.category && <span className="pill">{d.category}</span>}
                  {d.affectsChecksum && <span className="pill gold">checksum</span>}
                </li>
              ))}
            </ul>
            {game.integratedDlcs.length > 0 && (
              <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
                Part of the base game now: {game.integratedDlcs.join(", ")}
              </div>
            )}
          </div>
        )}

        {game && (
          <div className="card">
            <h3>
              Playset{game.playset ? `: ${game.playset.name}` : ""}{" "}
              {game.playset && <span className="pill">{game.playset.source === "launcher" ? "from launcher" : "from last launch"}</span>}
            </h3>
            {!game.playset && <div className="muted">No playset found.</div>}
            <ul className="list">
              {game.playset?.mods.map((m, i) => (
                <li key={i} style={{ opacity: m.enabled ? 1 : 0.5 }}>
                  <span className="mono muted" style={{ width: 18 }}>{(m.position ?? i) + 1}</span>
                  <span style={{ flex: 1 }}>{m.name}</span>
                  {m.enabled ? <span className="pill green">on</span> : <span className="pill">off</span>}
                </li>
              ))}
            </ul>
            <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
              {game.localMods.length} mod descriptors in your mod folder.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
