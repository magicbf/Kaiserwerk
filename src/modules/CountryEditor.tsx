// Editable country inspector, shown on the map when a mod is open.
import { useEffect, useState } from "react";
import { setValue } from "../../shared/edit";
import { IDEOLOGIES, IDEOLOGY_LABEL, type Ideology } from "../../shared/countryGen";
import type { CountryInfo, StateInfo } from "../../shared/types";
import { useCountryHistory } from "../lib/countryOps";
import { CommitInput } from "./StateEditor";

const hex = (c: [number, number, number]) => "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

export function CountryEditor({ c, states, onSelectState }: { c: CountryInfo; states: StateInfo[]; onSelectState: (id: number) => void }) {
  const { history: h, missing, ops } = useCountryHistory(c.tag);
  const [adj, setAdj] = useState("");
  useEffect(() => setAdj(""), [c.tag]);
  const owned = states.filter((s) => s.owner === c.tag);
  const capital = h?.capital ? states.find((s) => s.id === h.capital) : undefined;
  const ruling = h?.ruling ?? "neutrality";
  const rulingPct = h ? h.popularity[ruling] ?? 0 : 0;
  const hist = (label: string, fn: (t: string) => string) => h && void ops.editHistory(h.file, label, fn);

  return (
    <>
      <div className="eyebrow">Country · editing</div>
      <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type="color" className="swatchpick" title="Map colour" value={hex(c.color)} onChange={(e) => void ops.setColor(c, unhex(e.target.value))} />
        <CommitInput value={c.name} onCommit={(v) => v.trim() && ops.rename(c, v.trim(), adj.trim() || undefined)} />
      </h2>
      <div className="sub mono">{c.tag} · {owned.length} states</div>
      <div className="field">
        <label>Adjective</label>
        <div className="val">
          <input className="input" style={{ width: 130 }} placeholder="set with a rename" value={adj} onChange={(e) => setAdj(e.target.value)} />
        </div>
      </div>

      {missing && <section className="muted">This country has no history file, so it has no start-date setup yet.</section>}
      {h && (
        <>
          <div className="field">
            <label>Capital</label>
            <div className="val">
              <CommitInput value={h.capital ?? ""} list="kw-states-all" width={80} onCommit={(v) => Number(v) > 0 && hist(`Capital of ${c.name}: ${v}`, (t) => setValue(t, ["capital"], Number(v)))} />
              {capital && <button className="tag" onClick={() => onSelectState(capital.id)}>{capital.name}</button>}
              {capital && capital.owner !== c.tag && <span className="bad">not owned</span>}
            </div>
          </div>
          <section>
            <div className="eyebrow">Government</div>
            <div className="pillrow">
              {IDEOLOGIES.map((i) => (
                <button key={i} className={`pill selectable ${ruling === i ? "on" : ""}`} onClick={() => void ops.setRuling(h.file, i as Ideology, Math.max(rulingPct, 40))}>
                  {IDEOLOGY_LABEL[i]}
                </button>
              ))}
            </div>
            <div className="popbar">
              {IDEOLOGIES.map((i) => <span key={i} className={`ideo-${i}`} style={{ flex: h.popularity[i] || 0.0001 }} title={`${IDEOLOGY_LABEL[i]} ${h.popularity[i]}%`} />)}
            </div>
            <div className="numgrid">
              <label><span>Ruling party %</span><CommitInput type="number" width={64} value={rulingPct} onCommit={(v) => void ops.setRuling(h.file, ruling, Number(v) || 0)} /></label>
              <label>
                <span>Elections</span>
                <input type="checkbox" checked={h.elections} onChange={(e) => hist(`Elections in ${c.name}`, (t) => setValue(t, ["set_politics", "elections_allowed"], e.target.checked ? "yes" : "no"))} />
              </label>
              <label><span>Stability %</span><CommitInput type="number" width={64} value={h.stability ?? 50} onCommit={(v) => hist(`Stability of ${c.name}`, (t) => setValue(t, ["set_stability"], (Math.min(100, Math.max(0, Number(v))) / 100).toFixed(2)))} /></label>
              <label><span>War support %</span><CommitInput type="number" width={64} value={h.warSupport ?? 50} onCommit={(v) => hist(`War support of ${c.name}`, (t) => setValue(t, ["set_war_support"], (Math.min(100, Math.max(0, Number(v))) / 100).toFixed(2)))} /></label>
              <label><span>Research slots</span><CommitInput type="number" width={64} value={h.researchSlots ?? 3} onCommit={(v) => hist(`Research slots of ${c.name}`, (t) => setValue(t, ["set_research_slots"], Math.max(1, Math.round(Number(v)))))} /></label>
            </div>
          </section>
          <section className="muted mono" style={{ fontSize: 11 }}>{h.file}</section>
        </>
      )}
      <section>
        <div className="eyebrow">Owned states</div>
        <div className="provlist">
          {owned.map((s) => <button key={s.id} onClick={() => onSelectState(s.id)}>{s.name}</button>)}
        </div>
      </section>
    </>
  );
}
