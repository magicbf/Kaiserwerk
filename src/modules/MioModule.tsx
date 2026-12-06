// Military industrial organisations: a company that improves one kind of equipment. Start from a generic company or a
// country's own, then lay out its trait tree by clicking cells, and give each trait its bonuses.
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EQ_STATS } from "../../shared/equipment";
import { locToText, removeLocKey } from "../../shared/loc";
import { addTraitAt, blankMio, MIO_FILE, parseMios, placeTraits, removeTrait, upsertMio, writeMios, type Mio, type Trait } from "../../shared/mio";
import { humanKey } from "../../shared/modifiers";
import { setLocKey } from "../../shared/stateEdit";
import { BonusEditor } from "../components/BonusEditor";
import { api } from "../lib/api";
import { loadGameMios, type GameMios } from "../lib/mio";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

const LOC_FILE = "localisation/english/replace/kaiserwerk_mio_l_english.yml";
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "company";
const ICONS = ["GFX_generic_mio_trait_icon_efficiency_gain", "GFX_generic_mio_trait_icon_resources", "GFX_generic_mio_trait_icon_reliability", "GFX_generic_mio_trait_icon_maximum_speed", "GFX_generic_mio_trait_icon_breakthrough"];
const PROD = ["production_cost_factor", "production_efficiency_cap_factor", "production_factory_max_efficiency_factor", "production_factory_efficiency_gain_factor", "production_resource_need_factor"];
const ORG = ["military_industrial_organization_research_bonus", "military_industrial_organization_funds_gain", "military_industrial_organization_industrial_manufacturer_slot"];

const addLine = (text: string, key: string, v: number) => `${text.trim() ? text.trim() + "\n" : ""}${key} = ${v}`;

function QuickAdd({ keys, onAdd }: { keys: { key: string; label: string }[]; onAdd: (k: string) => void }) {
  return (
    <select className="input" style={{ width: "auto", marginBottom: 6 }} value="" onChange={(e) => e.target.value && onAdd(e.target.value)}>
      <option value="">+ add a common one…</option>
      {keys.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
    </select>
  );
}

export function MioModule() {
  const { settings, setModule } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [gm, setGm] = useState<GameMios | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [from, setFrom] = useState<"generic" | "country">("generic");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Mio | null>(null);
  const [nameT, setNameT] = useState("");
  const [traitNames, setTraitNames] = useState<Record<string, string>>({});
  const [tok, setTok] = useState<string | null>(null);
  const [tag, setTag] = useState("");

  useEffect(() => {
    if (!game) return;
    let live = true;
    loadGameMios(game).then((d) => live && setGm(d), (e) => live && setErr(String(e)));
    return () => { live = false; };
  }, [game]);

  const mine = useMemo(() => parseMios(p.mod ? p.current(MIO_FILE) ?? "" : ""), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const modLoc = (k: string) => {
    const m = new RegExp(`^\\s*${k}:\\d*\\s*"(.*)"`, "m").exec(p.current(LOC_FILE) ?? "");
    return m ? locToText(m[1]) : "";
  };

  if (!p.mod)
    return (
      <div className="empty"><div className="inner">
        <h2>Industrial organisations</h2>
        <p>Create or open a mod first.</p>
        <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
      </div></div>
    );

  const gameName = (id: string) => (gm?.names[id] ? locToText(gm.names[id]) : humanKey(id));
  const list = (gm?.orgs ?? []).filter((o) => (from === "generic" ? o.id.startsWith("generic_") : !o.id.startsWith("generic_")) && (!q || o.id.toLowerCase().includes(q.toLowerCase()) || gameName(o.id).toLowerCase().includes(q.toLowerCase())));

  const open = (m: Mio | null, id: string | null, nm = "", tn: Record<string, string> = {}) => {
    setSel(id);
    setDraft(m ? { ...m, traits: m.traits.map((t) => ({ ...t, parents: [...t.parents] })) } : null);
    setNameT(nm);
    setTraitNames(tn);
    setTok(null);
    setErr(null);
  };
  const openMine = (m: Mio) => open(m, m.id, modLoc(m.id), Object.fromEntries(m.traits.map((t) => [t.token, modLoc(t.name || `${m.id}_${t.token}`)])));

  const fresh = (kind: "base" | "copy") => async (g: Mio) => {
    const id = "kw_" + slug(gameName(g.id)).replace(/^kw_/, "");
    const allowed = tag.trim() ? `original_tag = ${tag.trim().toUpperCase()}` : "always = yes";
    const m: Mio = kind === "base" ? { ...blankMio(id, g.id), icon: g.icon, allowed, equipmentTypes: [], researchCategories: [] } : { ...g, id, allowed, available: "", visible: "", include: g.include };
    let tn: Record<string, string> = {};
    if (kind === "copy" && game) {
      const keys = g.traits.map((t) => t.name || `${g.id}_${t.token}`);
      const got = await api.locGet(game, "english", keys).catch(() => ({} as Record<string, string>));
      tn = Object.fromEntries(g.traits.map((t, i) => [t.token, locToText(got[keys[i]] ?? "").replace(/§./g, "")]));
      m.traits = m.traits.map((t, i) => (t.name ? t : { ...t, name: keys[i] }));
    }
    open(m, "", `${gameName(g.id)} (mine)`, tn);
  };

  const save = () => {
    const d = draft!;
    const id = d.id.trim() || "kw_" + slug(nameT);
    if (mine.some((x) => x.id === id) && sel === "") { setErr(`You already have ${id}.`); return; }
    const fixed = { ...d, id };
    const all = upsertMio(mine.filter((x) => x.id !== (sel || id)), fixed);
    let l = setLocKey(p.current(LOC_FILE) ?? "", "english", id, nameT.trim() || id);
    for (const t of fixed.traits) {
      const key = t.name || `${id}_${t.token}`;
      if (traitNames[t.token]?.trim()) l = setLocKey(l, "english", key, traitNames[t.token].trim());
      else if (!t.name) l = setLocKey(l, "english", key, humanKey(t.token));
    }
    p.apply(`Save organisation ${nameT || id}`, { [MIO_FILE]: writeMios(all), [LOC_FILE]: l });
    setSel(id);
    setDraft(fixed);
  };
  const remove = () => {
    if (!sel) return;
    const m = mine.find((x) => x.id === sel);
    const all = mine.filter((x) => x.id !== sel);
    let l = removeLocKey(p.current(LOC_FILE) ?? "", sel);
    for (const t of m?.traits ?? []) l = removeLocKey(removeLocKey(l, t.name || `${sel}_${t.token}`), `${t.name || `${sel}_${t.token}`}_desc`);
    p.apply(`Remove organisation ${sel}`, { [MIO_FILE]: all.length ? writeMios(all) : null, [LOC_FILE]: l });
    open(null, null);
  };

  const set = (patch: Partial<Mio>) => setDraft({ ...draft!, ...patch });
  const setTrait = (token: string, patch: Partial<Trait>) => set({ traits: draft!.traits.map((t) => (t.token === token ? { ...t, ...patch } : t)) });
  const places = draft ? placeTraits(draft.traits) : new Map<string, { x: number; y: number }>();
  const minX = Math.min(0, ...[...places.values()].map((v) => v.x)), minY = Math.min(0, ...[...places.values()].map((v) => v.y));
  const cols = Math.max(6, ...[...places.values()].map((v) => v.x - minX + 2)), rows = Math.max(4, ...[...places.values()].map((v) => v.y - minY + 2));
  const cur = draft?.traits.find((t) => t.token === tok) ?? null;

  const addAt = (x: number, y: number) => {
    let n = draft!.traits.length + 1;
    while (draft!.traits.some((t) => t.token === `trait_${n}`)) n++;
    const above = draft!.traits.find((t) => { const q2 = places.get(t.token)!; return q2.x === x && q2.y === y - 1; });
    const token = `trait_${n}`;
    set({ traits: addTraitAt(draft!, token, x, y, above ? [above.token] : []) });
    setTraitNames({ ...traitNames, [token]: "New trait" });
    setTok(token);
  };

  return (
    <div className="page">
      <div className="eyebrow">Content</div>
      <h2>Industrial organisations</h2>
      <p className="lead">A company that makes one kind of equipment better. Start from one of the game's, change who may have it, and build its trait tree by clicking cells.</p>
      {err && <div className="bad" style={{ marginBottom: 8 }}>{err}</div>}
      <div className="modelslayout">
        <div>
          <div className="card chared">
            <div className="eyebrow">Mine</div>
            {!mine.length && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Nothing yet.</div>}
            {mine.map((m) => <button key={m.id} className={`donor ${sel === m.id ? "on" : ""}`} style={{ width: "100%" }} onClick={() => openMine(m)}>{modLoc(m.id) || m.id}<span className="muted"> · {m.traits.length} traits</span></button>)}
          </div>
          <div className="card chared" style={{ marginTop: 14 }}>
            <div className="eyebrow">Start from the game's</div>
            <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
              <button className={`pill selectable ${from === "generic" ? "on" : ""}`} onClick={() => setFrom("generic")}>Generic companies</button>
              <button className={`pill selectable ${from === "country" ? "on" : ""}`} onClick={() => setFrom("country")}>Country companies</button>
            </div>
            <div className="field"><label>Only for country</label><div className="val"><input className="input" style={{ width: 90 }} placeholder="any, or TAG" value={tag} onChange={(e) => setTag(e.target.value.slice(0, 3))} /></div></div>
            <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="donorlist" style={{ maxHeight: 250, marginTop: 6 }}>
              {!gm && <div className="muted" style={{ fontSize: 12 }}>Reading the game's organisations…</div>}
              {list.map((o) => (
                <div key={o.id} className="donor" style={{ cursor: "default" }}>
                  {gameName(o.id)}<span className="muted"> · {o.traits.length} traits</span>
                  <div style={{ display: "flex", gap: 4, marginTop: 3 }}>
                    <button className="btn sm" title="Use it as a base: it keeps all its traits, you add or change" onClick={() => fresh("base")(o)}>Use as base</button>
                    {!!o.traits.length && <button className="btn sm" title="Copy every trait so you can edit them" onClick={() => fresh("copy")(o)}>Copy all traits</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card chared">
          {!draft && <div className="muted">Pick one of yours, or start from the game's on the left.</div>}
          {draft && (
            <>
              <div className="field"><label>Name</label><div className="val"><input className="input" value={nameT} onChange={(e) => setNameT(e.target.value)} /></div></div>
              {draft.include && <p className="muted" style={{ fontSize: 12 }}>Built on {gameName(draft.include)}: its traits come along, and the ones you add below are extra.</p>}
              <div className="field"><label>Icon</label><div className="val"><input className="input" value={draft.icon} placeholder="GFX_idea_generic_tank_manufacturer_1" onChange={(e) => set({ icon: e.target.value })} /></div></div>
              <div className="field"><label>Equipment</label><div className="val"><input className="input" value={draft.equipmentTypes.join(" ")} placeholder="e.g. infantry_equipment (space between)" onChange={(e) => set({ equipmentTypes: e.target.value.split(/\s+/).filter(Boolean) })} /></div></div>
              <details>
                <summary className="muted" style={{ cursor: "pointer", fontSize: 12 }}>Who can have it, and when (script)</summary>
                <div className="field"><label>Allowed</label><div className="val"><textarea className="input script" rows={3} value={draft.allowed} onChange={(e) => set({ allowed: e.target.value })} /></div></div>
                <div className="field"><label>Available</label><div className="val"><textarea className="input script" rows={3} value={draft.available} placeholder="empty = always" onChange={(e) => set({ available: e.target.value })} /></div></div>
              </details>

              {draft.initial && (
                <>
                  <div className="eyebrow" style={{ marginTop: 10 }}>Starting bonus</div>
                  <div className="muted" style={{ fontSize: 12 }}>Bonus to the equipment it makes (stats, cost):</div>
                  <QuickAdd keys={EQ_STATS.map((s) => ({ key: s.key, label: s.label }))} onAdd={(k) => set({ initial: { ...draft.initial!, equipment: addLine(draft.initial!.equipment, k, 0.05) } })} />
                  <BonusEditor value={draft.initial.equipment} onCommit={(v) => set({ initial: { ...draft.initial!, equipment: v } })} />
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Bonus to production:</div>
                  <QuickAdd keys={PROD.map((k) => ({ key: k, label: humanKey(k) }))} onAdd={(k) => set({ initial: { ...draft.initial!, production: addLine(draft.initial!.production, k, -0.05) } })} />
                  <BonusEditor value={draft.initial.production} onCommit={(v) => set({ initial: { ...draft.initial!, production: v } })} />
                </>
              )}

              <div className="eyebrow" style={{ marginTop: 12 }}>Trait tree (click an empty cell to add a trait)</div>
              <div className="miogrid" style={{ gridTemplateColumns: `repeat(${cols}, 56px)` }}>
                {Array.from({ length: rows * cols }, (_, i) => {
                  const x = (i % cols) + minX, y = Math.floor(i / cols) + minY;
                  const t = draft.traits.find((q2) => { const pl = places.get(q2.token)!; return pl.x === x && pl.y === y; });
                  return t ? (
                    <button key={i} className={`miotrait ${tok === t.token ? "on" : ""} ${t.special ? "special" : ""}`} title={traitNames[t.token] || t.token} onClick={() => setTok(t.token)}>{(traitNames[t.token] || t.token).slice(0, 12)}</button>
                  ) : (
                    <button key={i} className="miocell" aria-label="Add a trait here" onClick={() => addAt(x, y)}><Plus size={11} /></button>
                  );
                })}
              </div>

              {cur && (
                <div className="bonusgroup" style={{ marginTop: 10 }}>
                  <div className="eyebrow">Trait</div>
                  <div className="field"><label>Name</label><div className="val"><input className="input" value={traitNames[cur.token] ?? ""} onChange={(e) => setTraitNames({ ...traitNames, [cur.token]: e.target.value })} /></div></div>
                  <div className="field"><label>Icon</label><div className="val"><input className="input" list="kw-mioicons" value={cur.icon} onChange={(e) => setTrait(cur.token, { icon: e.target.value })} /><datalist id="kw-mioicons">{ICONS.map((i) => <option key={i} value={i} />)}</datalist></div></div>
                  <div className="field"><label>Needs</label><div className="val" style={{ flexWrap: "wrap", gap: 4 }}>
                    {draft.traits.filter((t) => t.token !== cur.token).map((t) => {
                      const on = cur.parents.includes(t.token);
                      return <button key={t.token} className={`pill selectable ${on ? "on" : ""}`} onClick={() => setTrait(cur.token, { parents: on ? cur.parents.filter((x) => x !== t.token) : [...cur.parents, t.token] })}>{traitNames[t.token] || t.token}</button>;
                    })}
                    {cur.parents.length > 1 && <select className="input" style={{ width: "auto" }} value={cur.parentMode} onChange={(e) => setTrait(cur.token, { parentMode: e.target.value as "any" | "all" })}><option value="any">any one of them</option><option value="all">all of them</option></select>}
                  </div></div>
                  <label className="muted" style={{ fontSize: 12 }}><input type="checkbox" checked={cur.special} onChange={(e) => setTrait(cur.token, { special: e.target.checked })} /> special (gold frame)</label>
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Better equipment:</div>
                  <QuickAdd keys={EQ_STATS.map((s) => ({ key: s.key, label: s.label }))} onAdd={(k) => setTrait(cur.token, { equipment: addLine(cur.equipment, k, 0.05) })} />
                  <BonusEditor key={cur.token + "e"} value={cur.equipment} onCommit={(v) => setTrait(cur.token, { equipment: v })} />
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Production:</div>
                  <QuickAdd keys={PROD.map((k) => ({ key: k, label: humanKey(k) }))} onAdd={(k) => setTrait(cur.token, { production: addLine(cur.production, k, -0.05) })} />
                  <BonusEditor key={cur.token + "p"} value={cur.production} onCommit={(v) => setTrait(cur.token, { production: v })} />
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>The company itself:</div>
                  <QuickAdd keys={ORG.map((k) => ({ key: k, label: humanKey(k) }))} onAdd={(k) => setTrait(cur.token, { organization: addLine(cur.organization, k, 0.1) })} />
                  <BonusEditor key={cur.token + "o"} value={cur.organization} onCommit={(v) => setTrait(cur.token, { organization: v })} />
                  <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => { set({ traits: removeTrait(draft, cur.token) }); setTok(null); }}><Trash2 size={14} /> Remove this trait</button>
                </div>
              )}

              <div style={{ display: "flex", gap: 6, marginTop: 14 }}>
                <button className="btn primary" disabled={!nameT.trim()} onClick={save}>Save</button>
                {sel && <button className="btn ghost" onClick={remove}><Trash2 size={14} /> Remove</button>}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Needs the Arms Against Tyranny expansion in the game. I could not run this in HOI4.</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
