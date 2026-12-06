import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useApp } from "../lib/store";
import { NAV, NAV_ITEMS } from "./nav";

function NavRail() {
  const { module, setModule, settings, setSettings } = useApp();
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const collapsed = settings.navCollapsed;

  const showTip = (e: React.MouseEvent, text: string) => {
    if (!collapsed) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ text, x: r.right + 10, y: r.top + r.height / 2 - 13 });
  };

  return (
    <nav className="nav" aria-label="Modules">
      <div className="nav-brand">
        <img src="/kaiserwerk-mark.svg" alt="" />
        <span className="wordmark">KAISERWERK</span>
      </div>
      <div className="nav-scroll">
        {NAV.map((g) => (
          <div className="nav-group" key={g.title}>
            <div className="nav-group-title">{g.title}</div>
            {g.items.map((it) => {
              const Icon = it.icon;
              return (
                <button
                  key={it.id}
                  className={`nav-item ${module === it.id ? "active" : ""}`}
                  onClick={() => setModule(it.id)}
                  onMouseEnter={(e) => showTip(e, it.label)}
                  onMouseLeave={() => setTip(null)}
                  aria-current={module === it.id ? "page" : undefined}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span className="label">{it.label}</span>
                  {!it.ready && <span className="soon">soon</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="nav-foot">
        <button
          className="nav-item"
          onClick={() => setSettings({ navCollapsed: !collapsed })}
          onMouseEnter={(e) => showTip(e, "Expand menu")}
          onMouseLeave={() => setTip(null)}
        >
          {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.8} /> : <PanelLeftClose size={18} strokeWidth={1.8} />}
          <span className="label">Collapse menu</span>
        </button>
      </div>
      {tip && (
        <div className="nav-tip" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
    </nav>
  );
}

function TopBar() {
  const { module, setModule, game } = useApp();
  const item = NAV_ITEMS.find((i) => i.id === module);
  const enabledMods = game?.playset?.mods.filter((m) => m.enabled).length ?? 0;
  return (
    <header className="topbar">
      <h1>{item?.label}</h1>
      <span className="crumb">{item?.group}</span>
      <span className="spacer" />
      <span className="crumb">
        Mod: <span style={{ color: "var(--kw-text-primary)" }}>none open</span>
      </span>
      {game && (
        <>
          <button className="chip" onClick={() => setModule("game")} title={game.install.versionName ?? ""}>
            <span className="dot" style={{ background: "var(--kw-state-success)" }} />
            HOI4 {game.install.rawVersion?.replace(/\.0$/, "") ?? "?"}
          </button>
          <button className="chip" onClick={() => setModule("game")}>
            DLC: {game.dlcs.length - game.disabledDlcs.length} of {game.dlcs.length}
          </button>
          <button className="chip" onClick={() => setModule("game")}>
            {enabledMods} {enabledMods === 1 ? "mod" : "mods"} in playset
          </button>
        </>
      )}
      <button className="btn primary" disabled title="Open or create a mod first">
        Export
      </button>
    </header>
  );
}

function StatusBar() {
  const { game, map, settings, detecting } = useApp();
  return (
    <footer className="statusbar">
      {detecting && <span>Looking for Hearts of Iron IV…</span>}
      {!detecting && !settings.gamePath && <span>No game install selected</span>}
      {game && (
        <>
          <span className="ok">● {game.install.source}</span>
          <span>{game.install.path}</span>
          <span>{game.counts.provinces.toLocaleString()} provinces</span>
          <span>{game.counts.states.toLocaleString()} states</span>
          {map && <span>map indexed in {map.meta.buildMs} ms</span>}
          <span className="ro">game files: read only</span>
        </>
      )}
    </footer>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { settings } = useApp();
  return (
    <div className={`shell ${settings.navCollapsed ? "collapsed" : ""}`}>
      <NavRail />
      <TopBar />
      <main className="main">{children}</main>
      <StatusBar />
    </div>
  );
}
