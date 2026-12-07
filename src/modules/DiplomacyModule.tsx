// Diplomacy and AI: factions, guarantees, treaties, wars and what the AI wants, on the date the game starts.
import { Handshake, Plus, ShieldHalf, Swords, Trash2, Brain } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { setLocKey } from "../../shared/stateEdit";
import { AI_KINDS, DIPLOMACY_FILE, DIPLOMACY_LOC, RELATIONS, factionKey, historyWithDiplomacy, parseDiplomacy, touched, type Diplomacy, type RelationKind } from "../../shared/diplomacy";
import { useCountryOps } from "../lib/countryOps";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";

type Tab = "factions" | "relations" | "wars" | "ai";
const WARGOALS = [["annex_everything", "Conquer everything"], ["take_state", "Take states"], ["puppet_wargoal_focus", "Make a puppet"], ["liberate", "Liberate"]] as const;
const toIso = (d: string) => { const [y, m, dd] = d.split(".").map(Number); return `${String(y || 1936).padStart(4, "0")}-${String(m || 1).padStart(2, "0")}-${String(dd || 1).padStart(2, "0")}`; };
const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return y ? `${y}.${m}.${d}` : "1936.1.1"; };

export function DiplomacyModule() {
  const { loadMap, map } = useApp();
  const p = useProject();
  const world = useWorld();
  const ops = useCountryOps();
  useEffect(() => { if (!map) loadMap(); }, [map, loadMap]);
  const editable = !!p.mod;
  const savedText = p.current(DIPLOMACY_FILE);
  const saved = useMemo(() => parseDiplomacy(savedText), [savedText]);
  const [d, setD] = useState<Diplomacy>(saved);
  const [tab, setTab] = useState<Tab>("factions");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setD(saved), [saved]);
  const name = (tag: string) => world?.countries.find((c) => c.tag === tag)?.name ?? "";
  const color = (tag: string) => world?.countries.find((c) => c.tag === tag)?.color;
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);

  const up = <K extends keyof Diplomacy>(k: K, i: number, patch: Partial<Diplomacy[K][number]>) => setD((x) => ({ ...x, [k]: (x[k] as unknown[]).map((r, j) => (j === i ? { ...(r as object), ...patch } : r)) }) as Diplomacy);
  const rm = (k: keyof Diplomacy, i: number) => setD((x) => ({ ...x, [k]: (x[k] as unknown[]).filter((_, j) => j !== i) }) as Diplomacy);

  const save = async () => {
    if (!editable) return;
    setMsg("Saving…");
    const files: Record<string, string | null> = { [DIPLOMACY_FILE]: JSON.stringify(d) };
    let l = p.current(DIPLOMACY_LOC) ?? "";
    for (const f of d.factions) l = setLocKey(l, "english", factionKey(f.id), f.name || f.id);
    files[DIPLOMACY_LOC] = l;
    const pairs = new Map<string, [string, string]>();
    for (const t of [...touched(saved), ...touched(d)]) pairs.set(t.join("|"), t);
    const byTag = new Map<string, string>();
    let skipped = 0;
    for (const [tag, date] of pairs.values()) {
      const hist = await ops.historyFile(tag);
      if (!hist) { skipped++; continue; }
      const base = byTag.get(hist) ?? (await p.effective(hist));
      byTag.set(hist, historyWithDiplomacy(base, tag, date, d));
    }
    for (const [f, t] of byTag) files[f] = t;
    p.apply("Change diplomacy and AI", files);
    setMsg(skipped ? `Saved. ${skipped} entries use a country without a history file and were left out.` : "Saved in the countries' history files.");
  };
  const today = "1936.1.1";
  const tagInput = (v: string, on: (s: string) => void, ph = "TAG") => (
    <span className="tagpick">
      <input className="input" style={{ width: 66 }} list="kw-tags" maxLength={3} value={v} placeholder={ph} onChange={(e) => on(e.target.value.toUpperCase())} />
      {color(v) && <span className="swatch" style={{ background: `rgb(${color(v)!.join(",")})` }} title={name(v)} />}
    </span>
  );
  const dateInput = (v: string, on: (s: string) => void) => <input type="date" className="input" style={{ width: 150 }} value={toIso(v)} onChange={(e) => on(fromIso(e.target.value))} />;

  return (
    <div className="page wide">
      <div className="eyebrow">World</div>
      <h2>Diplomacy &amp; AI</h2>
      <p className="lead">Set up who is allied, who guarantees whom, who is already at war, and what each country's AI is aiming for on the start date.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="card">
        <div className="tabs">
          {([["factions", "Factions", Handshake], ["relations", "Treaties & guarantees", ShieldHalf], ["wars", "Wars", Swords], ["ai", "AI strategies", Brain]] as const).map(([id, label, Icon]) => (
            <button key={id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}><Icon size={13} /> {label} <span className="muted">{d[id === "relations" ? "relations" : id].length}</span></button>
          ))}
        </div>

        {tab === "factions" && (
          <>
            {d.factions.map((f, i) => (
              <div key={i} className="evopt">
                <div className="row">
                  <input className="input" value={f.name} placeholder="Faction name, e.g. The Pact" onChange={(e) => up("factions", i, { name: e.target.value, id: f.id || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "_") || `f${i}` })} />
                  <span className="muted">led by</span>{tagInput(f.leader, (v) => up("factions", i, { leader: v }))}
                  {dateInput(f.date, (v) => up("factions", i, { date: v }))}
                  <button className="iconbtn" onClick={() => rm("factions", i)}><Trash2 size={13} /></button>
                </div>
                <div className="row"><span className="muted">Members</span>
                  {f.members.map((m, j) => <span key={j} className="row" style={{ gap: 2 }}>{tagInput(m, (v) => up("factions", i, { members: f.members.map((x, k) => (k === j ? v : x)) }))}<button className="iconbtn" onClick={() => up("factions", i, { members: f.members.filter((_, k) => k !== j) })}>×</button></span>)}
                  <button className="btn sm" onClick={() => up("factions", i, { members: [...f.members, ""] })}><Plus size={12} /> Member</button></div>
              </div>
            ))}
            <button className="btn sm" onClick={() => setD((x) => ({ ...x, factions: [...x.factions, { id: `faction_${Math.max(0, ...x.factions.map((f) => Number(/^faction_(\d+)$/.exec(f.id)?.[1] ?? 0))) + 1}`, name: "", date: today, leader: "", members: [] }] }))}><Plus size={13} /> New faction</button>
          </>
        )}

        {tab === "relations" && (
          <>
            {d.relations.map((r, i) => (
              <div key={i} className="row" style={{ marginBottom: 6 }}>
                {tagInput(r.from, (v) => up("relations", i, { from: v }))}
                <select className="input" style={{ width: "auto" }} value={r.kind} onChange={(e) => up("relations", i, { kind: e.target.value as RelationKind })}>{RELATIONS.map((x) => <option key={x.id} value={x.id}>{x.verb}</option>)}</select>
                {tagInput(r.to, (v) => up("relations", i, { to: v }))}
                {dateInput(r.date, (v) => up("relations", i, { date: v }))}
                <button className="iconbtn" onClick={() => rm("relations", i)}><Trash2 size={13} /></button>
              </div>
            ))}
            <button className="btn sm" onClick={() => setD((x) => ({ ...x, relations: [...x.relations, { date: today, from: "", to: "", kind: "guarantee" }] }))}><Plus size={13} /> Add</button>
          </>
        )}

        {tab === "wars" && (
          <>
            {d.wars.map((w, i) => (
              <div key={i} className="row" style={{ marginBottom: 6 }}>
                {tagInput(w.attacker, (v) => up("wars", i, { attacker: v }))}
                <span className="muted">declares war on</span>
                {tagInput(w.defender, (v) => up("wars", i, { defender: v }))}
                <select className="input" style={{ width: "auto" }} value={w.goal} onChange={(e) => up("wars", i, { goal: e.target.value })}>{WARGOALS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
                {dateInput(w.date, (v) => up("wars", i, { date: v }))}
                <button className="iconbtn" onClick={() => rm("wars", i)}><Trash2 size={13} /></button>
              </div>
            ))}
            <button className="btn sm" onClick={() => setD((x) => ({ ...x, wars: [...x.wars, { date: today, attacker: "", defender: "", goal: "annex_everything" }] }))}><Plus size={13} /> Add a war</button>
            <p className="muted" style={{ fontSize: 12 }}>Allies and guarantors join on their own, as in the game.</p>
          </>
        )}

        {tab === "ai" && (
          <>
            {d.ai.map((a, i) => (
              <div key={i} className="row" style={{ marginBottom: 6 }}>
                {tagInput(a.tag, (v) => up("ai", i, { tag: v }))}
                <select className="input" style={{ width: "auto" }} title={AI_KINDS.find((k) => k.id === a.kind)?.help} value={a.kind} onChange={(e) => up("ai", i, { kind: e.target.value })}>{AI_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
                {tagInput(a.target, (v) => up("ai", i, { target: v }))}
                <input type="range" min={-200} max={400} step={25} value={a.value} onChange={(e) => up("ai", i, { value: Number(e.target.value) })} /><span className="muted mono" style={{ width: 40 }}>{a.value}</span>
                {dateInput(a.date, (v) => up("ai", i, { date: v }))}
                <button className="iconbtn" onClick={() => rm("ai", i)}><Trash2 size={13} /></button>
              </div>
            ))}
            <button className="btn sm" onClick={() => setD((x) => ({ ...x, ai: [...x.ai, { date: today, tag: "", kind: "conquer", target: "", value: 100 }] }))}><Plus size={13} /> Add</button>
            <p className="muted" style={{ fontSize: 12 }}>Strength: 100 is a firm wish, 200 or more makes the AI act on it, negative values mean the opposite.</p>
          </>
        )}

        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" disabled={!editable || !dirty} onClick={() => void save()}>Save diplomacy</button>
          {dirty && <span className="muted">Unsaved changes</span>}
          {msg && !dirty && <span className="muted">{msg}</span>}
        </div>
      </div>
      <datalist id="kw-tags">{(world?.countries ?? []).map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
    </div>
  );
}
