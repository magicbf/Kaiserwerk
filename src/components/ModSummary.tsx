// What is in the open mod, and whether the game will load it.
import { Check, CircleAlert } from "lucide-react";
import { useMemo } from "react";
import { summarise } from "../../shared/summary";
import { modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";
import type { ModuleId } from "../lib/store";

const PREFIXES = ["common/", "events/", "history/states/", "music/"];

export function useModSummary() {
  const p = useProject();
  return useMemo(() => {
    const all = new Map<string, string>();
    for (const pre of PREFIXES) for (const [k, v] of modFilesUnder(p, pre)) if (!/\.(ogg|dds|tga|png|mesh)$/i.test(k)) all.set(k, v);
    const sum = summarise(all);
    sum.files = new Set([...p.saved.keys(), ...[...p.pending].filter(([, v]) => v !== null).map(([k]) => k)]).size;
    return sum;
  }, [p.saved, p.pending, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function ModSummary() {
  const p = useProject();
  const { game, setModule } = useApp();
  const s = useModSummary();
  if (!p.mod) return null;

  const tiles: [string, number, ModuleId][] = [
    ["Countries", s.countries, "countries"],
    ["States", s.states, "states"],
    ["Focus trees", s.focusTrees, "focus"],
    ["Focuses", s.focuses, "focus"],
    ["Technologies", s.techs, "tech"],
    ["Characters", s.characters, "characters"],
    ["National spirits", s.spirits, "ideas"],
    ["Events", s.events, "events"],
    ["Decisions", s.decisions, "decisions"],
    ["Radio stations", s.stations, "radio"],
    ["Songs", s.songs, "radio"],
  ];
  const norm = (x: string) => x.replace(/[\\/]+/g, "/").toLowerCase();
  const inPlayset = game?.playset?.mods.some((m) => m.name.toLowerCase() === p.mod!.name.toLowerCase() || (m.path && norm(m.path) === norm(p.mod!.path)));
  const enabled = game?.playset?.mods.find((m) => m.name.toLowerCase() === p.mod!.name.toLowerCase())?.enabled;

  return (
    <>
      <div className="tiles">
        {tiles.filter(([, n]) => n > 0).map(([label, n, mod]) => (
          <button key={label} className="tile" onClick={() => setModule(mod)}>
            <span className="tilenum">{n.toLocaleString()}</span>
            <span className="muted">{label}</span>
          </button>
        ))}
        {tiles.every(([, n]) => n === 0) && <span className="muted">Nothing added yet. Pick something from the menu on the left.</span>}
      </div>
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>{s.files} files in the mod.</div>
      <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
        {inPlayset && enabled !== false ? <Check size={14} color="var(--kw-state-ok, #6fae6a)" /> : <CircleAlert size={14} color="var(--kw-state-warning, #d9a441)" />}
        {inPlayset
          ? enabled === false ? "Your playset has this mod, but it is switched off. Switch it on in the game's launcher." : `In your playset${game?.playset ? ` "${game.playset.name}"` : ""}. Start the game from the launcher to try it.`
          : "Not in your playset yet. Open the Paradox launcher, go to Playsets, and add this mod from \"My mods\" (save here first)."}
      </div>
    </>
  );
}
