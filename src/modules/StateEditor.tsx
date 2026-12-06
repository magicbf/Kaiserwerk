// Editable state inspector, shown on the map when a mod is open.
import { Plus, Scissors, X } from "lucide-react";
import { useEffect, useState } from "react";
import * as se from "../../shared/stateEdit";
import type { CountryInfo, StateInfo } from "../../shared/types";
import { RESOURCES, STATE_BUILDINGS, STATE_CATEGORIES, type useStateOps } from "../lib/stateOps";

type Ops = ReturnType<typeof useStateOps>;
const pretty = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const rgbCss = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;

/** Text/number input that commits on Enter or blur, and resets when the source value changes. */
export function CommitInput({ value, onCommit, type = "text", width, list, placeholder }: { value: string | number; onCommit: (v: string) => void; type?: "text" | "number"; width?: number; list?: string; placeholder?: string }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => {
    if (v !== String(value)) onCommit(v);
  };
  return (
    <input
      className="input"
      type={type}
      value={v}
      list={list}
      placeholder={placeholder}
      min={type === "number" ? 0 : undefined}
      style={width ? { width } : undefined}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setV(String(value));
      }}
    />
  );
}

function TagChip({ tag, countryByTag, onRemove }: { tag: string; countryByTag: Map<string, CountryInfo>; onRemove?: () => void }) {
  const c = countryByTag.get(tag);
  return (
    <span className="tag">
      <span className="swatch" style={{ background: c ? rgbCss(c.color) : "#666" }} />
      {c?.name ?? tag} <span className="muted mono">{tag}</span>
      {onRemove && (
        <button className="chipx" onClick={onRemove} aria-label={`Remove ${tag}`}>
          <X size={11} />
        </button>
      )}
    </span>
  );
}

function TagList({ tags, countryByTag, onChange, label }: { tags: string[]; countryByTag: Map<string, CountryInfo>; onChange: (t: string[]) => void; label: string }) {
  const [adding, setAdding] = useState("");
  const add = () => {
    const t = adding.trim().toUpperCase();
    if (countryByTag.has(t) && !tags.includes(t)) onChange([...tags, t]);
    setAdding("");
  };
  return (
    <div className="val taglist">
      {tags.map((t) => (
        <TagChip key={t} tag={t} countryByTag={countryByTag} onRemove={() => onChange(tags.filter((x) => x !== t))} />
      ))}
      <input
        className="input"
        style={{ width: 70 }}
        list="kw-tags"
        placeholder="+ tag"
        aria-label={`Add ${label}`}
        value={adding}
        onChange={(e) => setAdding(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
        onBlur={add}
      />
    </div>
  );
}

export function StateEditor({ s, ops, countryByTag, onSelectProvince, painting, onPaint }: {
  s: StateInfo;
  ops: Ops;
  countryByTag: Map<string, CountryInfo>;
  onSelectProvince: (pid: number) => void;
  painting: boolean;
  onPaint: () => void;
}) {
  const ed = (label: string, fn: (t: string) => string) => void ops.edit(s, label, fn);
  const tagOk = (t: string) => countryByTag.has(t.trim().toUpperCase());
  const [moreB, setMoreB] = useState(false);
  const shownB = moreB ? STATE_BUILDINGS : STATE_BUILDINGS.filter((b) => ["infrastructure", "industrial_complex", "arms_factory", "dockyard", "air_base"].includes(b) || s.buildings[b]);
  return (
    <>
      <div className="eyebrow">State · editing</div>
      <h2>
        <CommitInput value={s.name} onCommit={(v) => v.trim() && void ops.rename(s, v.trim())} />
      </h2>
      <div className="sub mono">STATE {s.id} · {s.provinces.length} provinces</div>

      <div className="field">
        <label>Owner</label>
        <div className="val">
          <CommitInput value={s.owner ?? ""} list="kw-tags" width={90} onCommit={(v) => tagOk(v) && ed(`Set owner of ${s.name} to ${v.toUpperCase()}`, (t) => se.setOwner(t, v.trim().toUpperCase()))} />
          {s.owner && <TagChip tag={s.owner} countryByTag={countryByTag} />}
        </div>
      </div>
      <div className="field">
        <label>Controller</label>
        <div className="val">
          <CommitInput value={s.controller ?? ""} list="kw-tags" width={90} placeholder="owner" onCommit={(v) => (!v.trim() || tagOk(v)) && ed(`Set controller of ${s.name}`, (t) => se.setController(t, v.trim() ? v.trim().toUpperCase() : null))} />
        </div>
      </div>
      <div className="field">
        <label>Core of</label>
        <TagList label="core" tags={s.cores} countryByTag={countryByTag} onChange={(tags) => ed(`Set cores of ${s.name}`, (t) => se.setCores(t, tags))} />
      </div>
      <div className="field">
        <label>Claimed by</label>
        <TagList label="claim" tags={s.claims} countryByTag={countryByTag} onChange={(tags) => ed(`Set claims on ${s.name}`, (t) => se.setClaims(t, tags))} />
      </div>
      <div className="field">
        <label>Population</label>
        <div className="val"><CommitInput type="number" width={120} value={s.manpower} onCommit={(v) => ed(`Set population of ${s.name}`, (t) => se.setManpower(t, Number(v) || 0))} /></div>
      </div>
      <div className="field">
        <label>Category</label>
        <div className="val">
          <select className="input" value={s.category ?? ""} onChange={(e) => ed(`Set category of ${s.name}`, (t) => se.setCategory(t, e.target.value))}>
            {!s.category && <option value="">—</option>}
            {[...new Set([...STATE_CATEGORIES, ...(s.category ? [s.category] : [])])].map((c) => (
              <option key={c} value={c}>{pretty(c)}</option>
            ))}
          </select>
        </div>
      </div>

      <section>
        <div className="eyebrow" style={{ display: "flex" }}>
          <span style={{ flex: 1 }}>Buildings</span>
          <button className="linkbtn" onClick={() => setMoreB((m) => !m)}>{moreB ? "fewer" : "all"}</button>
        </div>
        <div className="numgrid">
          {shownB.map((b) => (
            <label key={b}>
              <span>{pretty(b)}</span>
              <CommitInput type="number" width={64} value={s.buildings[b] ?? 0} onCommit={(v) => ed(`Set ${pretty(b).toLowerCase()} in ${s.name}`, (t) => se.setBuilding(t, b, Math.max(0, Math.round(Number(v) || 0))))} />
            </label>
          ))}
        </div>
      </section>

      <section>
        <div className="eyebrow">Resources</div>
        <div className="numgrid">
          {RESOURCES.map((r) => (
            <label key={r}>
              <span>{pretty(r)}</span>
              <CommitInput type="number" width={64} value={s.resources[r] ?? 0} onCommit={(v) => ed(`Set ${r} in ${s.name}`, (t) => se.setResource(t, r, Math.max(0, Math.round(Number(v) || 0))))} />
            </label>
          ))}
        </div>
      </section>

      <section>
        <div className="eyebrow">Victory points</div>
        <div className="provlist">
          {s.victoryPoints.length ? s.victoryPoints.map(([pid, v]) => <button key={pid} onClick={() => onSelectProvince(pid)}>{pid}: {v}</button>) : <span className="muted">None. Select a province to add some.</span>}
        </div>
      </section>

      <section>
        <div className="eyebrow">Provinces</div>
        <div className="provlist">
          {s.provinces.map((pid) => <button key={pid} onClick={() => onSelectProvince(pid)}>{pid}</button>)}
        </div>
        <button className={`btn sm ${painting ? "primary" : ""}`} style={{ marginTop: 8 }} onClick={onPaint}>
          <Plus size={13} /> {painting ? "Painting into this state…" : "Paint provinces into this state"}
        </button>
      </section>
      <section className="muted mono" style={{ fontSize: 11 }}>{s.file}</section>
    </>
  );
}

export function ProvinceEdit({ pid, s, ops, onNewState }: { pid: number; s: StateInfo | undefined; ops: Ops; onNewState: (id: number) => void }) {
  const vp = s?.victoryPoints.find(([p]) => p === pid)?.[1] ?? 0;
  const [name, setName] = useState("");
  if (!s) return null;
  return (
    <section>
      <div className="eyebrow">Edit</div>
      <div className="field">
        <label>Victory points</label>
        <div className="val"><CommitInput type="number" width={80} value={vp} onCommit={(v) => void ops.setVictoryPoints(s, pid, Math.max(0, Number(v) || 0))} /></div>
      </div>
      {s.provinces.length > 1 && (
        <div className="field">
          <label>Split off</label>
          <div className="val">
            <input className="input" placeholder="New state name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 140 }} />
            <button
              className="btn sm"
              onClick={async () => {
                const id = await ops.newState([pid], name.trim() || `New state`);
                if (id) onNewState(id);
                setName("");
              }}
            >
              <Scissors size={13} /> New state
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
