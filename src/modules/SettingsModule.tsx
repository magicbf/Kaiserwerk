import { Download } from "lucide-react";
import { useState } from "react";
import { inTauri } from "../lib/api";

export function SettingsModule() {
  const [status, setStatus] = useState<string>("");

  const check = async () => {
    if (!inTauri) {
      setStatus("Updates are checked by the desktop app. You're running the browser preview.");
      return;
    }
    setStatus("Checking…");
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check();
      if (!update) return setStatus("You're on the latest version.");
      setStatus(`Version ${update.version} is available. Downloading…`);
      await update.downloadAndInstall();
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (e) {
      setStatus(`Could not check for updates: ${e}`);
    }
  };

  return (
    <div className="page">
      <div className="eyebrow">Tools</div>
      <h2>Settings &amp; updates</h2>
      <p className="lead">Kaiserwerk updates itself from GitHub Releases. Updates are signed, and install the next time you start the app.</p>
      <div className="cards">
        <div className="card">
          <h3>Updates</h3>
          <dl className="kv" style={{ marginBottom: 12 }}>
            <dt>Version</dt>
            <dd className="mono">{__APP_VERSION__}</dd>
            <dt>Channel</dt>
            <dd>Stable</dd>
          </dl>
          <button className="btn" onClick={() => void check()}>
            <Download size={14} /> Check for updates
          </button>
          {status && <div className="muted" style={{ marginTop: 10 }}>{status}</div>}
        </div>
      </div>
    </div>
  );
}
