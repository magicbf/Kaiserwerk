// Bonuses of a technology as rows: search an effect, type a number. Unit groups hold unit stats.
// Anything the rows cannot show stays in a text box underneath, so nothing is lost.
import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { joinBonuses, splitBonuses, UNIT_CATEGORIES, UNIT_STATS, type Row, type Val } from "../../shared/bonuses";
import { locToText } from "../../shared/loc";
import { humanKey, isFactor, parseModifierDoc, type ModifierDef } from "../../shared/modifiers";
import { api } from "../lib/api";
import { useApp } from "../lib/store";

function useModifierDefs(game: string | undefined) {
  const [defs, setDefs] = useState<ModifierDef[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!game) return;
    api.gameReadFile(game, "documentation/modifiers_documentation.md").then((t) => {
      const d = parseModifierDoc(t);
      setDefs(d);
      api.locGet(game, "english", d.map((m) => `MODIFIER_${m.key.toUpperCase()}`)).then((got) => {
        const out: Record<string, string> = {};
        for (const m of d) {
          const v = got[`MODIFIER_${m.key.toUpperCase()}`];
          if (v) out[m.key] = locToText(v).replace(/§./g, "");
        }
        setLabels(out);
      }, () => {});
    }, () => setDefs([]));
  }, [game]);
  return { defs, labels };
}

function RowEdit({ r, label, onChange, onRemove, ro }: { r: Row; label: string; onChange: (v: Val) => void; onRemove: () => void; ro: boolean }) {
  const pct = typeof r.value === "number" && isFactor(r.key);
  return (
    <div className="modrow">
      <span className="modname" title={r.key}>{label}</span>
      {typeof r.value === "boolean" ? (
        <select className="input" style={{ width: 90 }} disabled={ro} value={r.value ? "yes" : "no"} onChange={(e) => onChange(e.target.value === "yes")}><option>yes</option><option>no</option></select>
      ) : (
        <>
          <input type="number" className="input" style={{ width: 100 }} readOnly={ro} step={pct ? 1 : 0.01}
            value={pct ? Math.round(r.value * 1000) / 10 : r.value}
            onChange={(e) => onChange(pct ? Number(e.target.value) / 100 : Number(e.target.value))} />
          {pct && <span className="muted">%</span>}
        </>
      )}
      {!ro && <button className="iconbtn" onClick={onRemove} aria-label="Remove"><X size={13} /></button>}
    </div>
  );
}

export function BonusEditor({ value, readOnly, onCommit }: { value: string; readOnly?: boolean; onCommit: (v: string) => void }) {
  const { settings } = useApp();
  const { defs, labels } = useModifierDefs(settings.gamePath ?? undefined);
  const b = useMemo(() => splitBonuses(value), [value]);
  const [q, setQ] = useState("");
  const [rest, setRest] = useState(b.rest);
  useEffect(() => setRest(b.rest), [b.rest]);
  const ro = !!readOnly;
  const label = (k: string) => labels[k] ?? humanKey(k);
  const commit = (n: typeof b) => onCommit(joinBonuses(n));
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return defs.filter((d) => d.key.includes(s.replace(/\s+/g, "_")) || (labels[d.key] ?? "").toLowerCase().includes(s)).slice(0, 12);
  }, [q, defs, labels]);

  return (
    <div>
      {b.rows.map((r, i) => (
        <RowEdit key={r.key + i} r={r} ro={ro} label={label(r.key)}
          onChange={(v) => commit({ ...b, rows: b.rows.map((x, k) => (k === i ? { key: x.key, value: v } : x)) })}
          onRemove={() => commit({ ...b, rows: b.rows.filter((_, k) => k !== i) })} />
      ))}
      {b.groups.map((g, gi) => (
        <div key={g.name + gi} className="bonusgroup">
          <div className="modrow">
            <input className="input" list="kw-unitcats" style={{ flex: 1 }} readOnly={ro} defaultValue={g.name} placeholder="Which units? e.g. category_light_infantry"
              onBlur={(e) => e.target.value.trim() && e.target.value !== g.name && commit({ ...b, groups: b.groups.map((x, k) => (k === gi ? { ...x, name: e.target.value.trim() } : x)) })} />
            {!ro && <button className="iconbtn" onClick={() => commit({ ...b, groups: b.groups.filter((_, k) => k !== gi) })} aria-label="Remove group"><X size={13} /></button>}
          </div>
          {g.rows.map((r, ri) => (
            <RowEdit key={r.key + ri} r={r} ro={ro} label={humanKey(r.key)}
              onChange={(v) => commit({ ...b, groups: b.groups.map((x, k) => (k === gi ? { ...x, rows: x.rows.map((y, j) => (j === ri ? { key: y.key, value: v } : y)) } : x)) })}
              onRemove={() => commit({ ...b, groups: b.groups.map((x, k) => (k === gi ? { ...x, rows: x.rows.filter((_, j) => j !== ri) } : x)).filter((x) => x.rows.length) })} />
          ))}
          {!ro && (
            <select className="input" style={{ width: "auto" }} value="" onChange={(e) => e.target.value && commit({ ...b, groups: b.groups.map((x, k) => (k === gi ? { ...x, rows: [...x.rows, { key: e.target.value, value: 0.05 }] } : x)) })}>
              <option value="">+ add a unit stat…</option>
              {UNIT_STATS.filter((s) => !g.rows.some((r) => r.key === s)).map((s) => <option key={s} value={s}>{humanKey(s)}</option>)}
            </select>
          )}
        </div>
      ))}
      <datalist id="kw-unitcats">{UNIT_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
      {!ro && (
        <>
          <div className="modadd">
            <input className="input" placeholder={`Add a bonus: search ${defs.length} effects (try "research", "factory", "stability")`} value={q} onChange={(e) => setQ(e.target.value)} />
            {!!hits.length && (
              <div className="modhits">
                {hits.map((d) => (
                  <button key={d.key} onClick={() => { commit({ ...b, rows: [...b.rows, { key: d.key, value: d.kind === "bool" ? true : isFactor(d.key) ? 0.1 : 1 }] }); setQ(""); }}>
                    {label(d.key)} <span className="muted mono">{d.key}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="btn sm" style={{ marginTop: 6 }} onClick={() => commit({ ...b, groups: [...b.groups, { name: "category_infantry", rows: [{ key: "soft_attack", value: 0.05 }] }] })}><Plus size={13} /> Bonus for a kind of unit</button>
        </>
      )}
      {(b.rest.trim() || !ro) && (
        <details style={{ marginTop: 8 }} open={!!b.rest.trim()}>
          <summary className="muted" style={{ fontSize: 12, cursor: "pointer" }}>Other effects (script)</summary>
          <textarea className="input script" spellCheck={false} readOnly={ro} rows={Math.min(10, Math.max(3, rest.split("\n").length + 1))} value={rest}
            onChange={(e) => setRest(e.target.value)} onBlur={() => rest !== b.rest && commit({ ...b, rest })} />
        </details>
      )}
    </div>
  );
}
