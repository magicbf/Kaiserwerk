// Build effects and conditions by clicking: pick an action from a list, fill in typed fields.
// Anything the catalog does not know stays editable as a plain `key = value` row, so no script is ever lost.
import { Plus, Trash2, Type } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { IDEOLOGIES } from "../../shared/countryGen";
import {
  CATALOG,
  SCOPES,
  defaultFor,
  explainEntry,
  findEntry,
  findScope,
  isStateScope,
  isTagScope,
  newNode,
  type CatalogEntry,
  type Field,
  type FieldType,
  type Kind,
} from "../../shared/scriptCatalog";
import { hasComments, parseScript, printScript, type ScriptNode } from "../../shared/scriptTree";
import { RESOURCES, STATE_BUILDINGS } from "../lib/stateOps";
import { parseExtras, EXTRAS_FILE } from "../../shared/countryExtras";
import { catalogEntries, parseScripted, SCRIPTED_FILE } from "../../shared/scripted";
import { setExtraEntries } from "../../shared/scriptCatalog";
import { useProject } from "../lib/project";
import { useIdeologies } from "../lib/ideologies";
import { useWorld } from "../lib/world";

/** Extra suggestions a screen can pass in (focus ids, tech ids, ideas ...). */
export type Suggestions = Partial<Record<FieldType, string[]>>;

const LISTS: Partial<Record<FieldType, string[]>> = {
  ideology: [...IDEOLOGIES],
  building: STATE_BUILDINGS,
  resource: RESOURCES,
  dlc: ["Waking the Tiger", "Death or Dishonor", "Together for Victory", "Man the Guns", "No Step Back", "By Blood Alone", "Arms Against Tyranny", "La Resistance", "Battle for the Bosporus", "Götterdämmerung"],
  wargoal: ["annex_everything", "take_state", "take_state_focus", "puppet_wargoal_focus", "civil_war", "liberate"],
  category: ["land_doctrine", "air_doctrine", "naval_doctrine", "infantry_weapons", "armor", "artillery", "industry", "electronics"],
  equipment: ["infantry_equipment", "support_equipment", "artillery_equipment", "anti_tank_equipment", "motorized_equipment", "light_tank_chassis", "convoy"],
};
const pretty = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

type Path = number[];
function update(nodes: ScriptNode[], path: Path, fn: (list: ScriptNode[], i: number) => ScriptNode[]): ScriptNode[] {
  if (path.length === 1) return fn(nodes, path[0]);
  const [h, ...rest] = path;
  return nodes.map((n, i) => (i === h ? { ...n, value: update(n.value as ScriptNode[], rest, fn) } : n));
}
function updateChildren(nodes: ScriptNode[], path: Path, fn: (list: ScriptNode[]) => ScriptNode[]): ScriptNode[] {
  if (!path.length) return fn(nodes);
  const [h, ...rest] = path;
  return nodes.map((n, i) => (i === h ? { ...n, value: updateChildren(n.value as ScriptNode[], rest, fn) } : n));
}

function ValueInput({ type, value, onChange, readOnly, list }: { type: FieldType; value: string; onChange: (v: string) => void; readOnly?: boolean; list?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => v !== value && onChange(v);
  if (type === "bool")
    return (
      <select className="input sb-val" disabled={readOnly} value={value === "no" ? "no" : "yes"} onChange={(e) => onChange(e.target.value)}>
        <option value="yes">yes</option>
        <option value="no">no</option>
      </select>
    );
  const numeric = type === "number" || type === "int" || type === "percent";
  return (
    <input
      className={`input sb-val ${numeric ? "num" : "mono"}`}
      readOnly={readOnly}
      type="text"
      inputMode={numeric ? "decimal" : undefined}
      list={list}
      value={v}
      placeholder={type === "loc" ? "text key" : type === "percent" ? "0.05 = 5%" : undefined}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setV(value);
      }}
    />
  );
}

export function ScriptBuilder({ value, onCommit, kind, readOnly, suggestions, placeholder }: { value: string; onCommit: (v: string) => void; kind: Kind; readOnly?: boolean; suggestions?: Suggestions; placeholder?: string }) {
  const world = useWorld();
  const ideo = useIdeologies();
  const proj = useProject();
  const extrasText = proj.current(EXTRAS_FILE);
  const scriptedText = proj.current(SCRIPTED_FILE);
  useMemo(() => setExtraEntries(catalogEntries(parseScripted(scriptedText))), [scriptedText]);
  const commented = hasComments(value);
  const [asText, setAsText] = useState(false);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const nodes = useMemo(() => parseScript(value), [value]);
  const uid = useMemo(() => `sb${Math.random().toString(36).slice(2, 8)}`, []);
  const lists = useMemo(() => {
    const out: Partial<Record<FieldType, string[]>> = { ...LISTS, ideology: ideo.groupIds, ideology_type: ideo.typeIds, cosmetic: parseExtras(extrasText).cosmetic.map((c) => c.id), ...suggestions };
    if (world) {
      out.tag = world.countries.map((c) => c.tag);
      out.state = world.states.map((s) => String(s.id));
    }
    return out;
  }, [world, suggestions, ideo, extrasText]);
  const listFor = (t: FieldType) => (lists[t]?.length ? `${uid}-${t}` : undefined);

  const emit = (next: ScriptNode[]) => onCommit(printScript(next));

  if (asText || commented)
    return (
      <div className="sb">
        <textarea
          className="input script"
          spellCheck={false}
          readOnly={readOnly}
          rows={Math.min(14, Math.max(3, text.split("\n").length + 1))}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text !== value && onCommit(text)}
        />
        <div className="sb-foot muted">
          {commented ? "This script has comments, so it stays as text to keep them. " : ""}
          {!commented && (
            <button className="btn sm ghost" onClick={() => setAsText(false)}>Edit with buttons</button>
          )}
        </div>
      </div>
    );

  const addTo = (parent: Path, e: CatalogEntry | { scope: string }, scopeKind: "country" | "state") => {
    let node: ScriptNode = "key" in e ? (newNode(e) as ScriptNode) : { key: e.scope, op: "=", value: [] };
    // A state action used at country level goes inside a state block, as the game needs.
    if ("key" in e && e.scope === "state" && scopeKind === "country") node = { key: lists.state?.[0] ?? "64", op: "=", value: [node] };
    emit(updateChildren(nodes, parent, (list) => [...list, node]));
  };

  const renderField = (n: ScriptNode, path: Path, f: Field) => {
    const kids = n.value as ScriptNode[];
    const idx = kids.findIndex((c) => c.key === f.key);
    const cur = idx >= 0 && typeof kids[idx].value === "string" ? (kids[idx].value as string) : "";
    return (
      <label key={f.key} className="sb-field">
        <span>{f.label}</span>
        <ValueInput
          type={f.type}
          value={cur || (idx < 0 ? "" : cur)}
          readOnly={readOnly}
          list={listFor(f.type)}
          onChange={(v) => {
            if (v === "" && f.optional) return emit(update(nodes, [...path, idx], (l, i) => l.filter((_, k) => k !== i)));
            if (idx >= 0) return emit(update(nodes, [...path, idx], (l, i) => l.map((c, k) => (k === i ? { ...c, value: v } : c))));
            emit(updateChildren(nodes, path, (l) => [...l, { key: f.key, op: "=", value: v }]));
          }}
        />
      </label>
    );
  };

  const renderNodes = (list: ScriptNode[], parent: Path, inner: Kind, scopeKind: "country" | "state") => (
    <>
      {list.map((n, i) => {
        const path = [...parent, i];
        const remove = !readOnly && (
          <button className="iconbtn" title="Remove" onClick={() => emit(update(nodes, path, (l, k) => l.filter((_, j) => j !== k)))}>
            <Trash2 size={13} />
          </button>
        );
        const key = n.key;
        const entry = findEntry(inner, key);
        const scope = findScope(key);
        // limit = { ... } is a condition block of its parent
        if (key === "limit" && Array.isArray(n.value))
          return (
            <div className="sb-block sb-limit" key={i}>
              <div className="sb-head"><span className="sb-tag">only when</span>{remove}</div>
              <div className="sb-body">{renderNodes(n.value, path, "trigger", scopeKind)}</div>
              {!readOnly && <AddMenu kind="trigger" scope={scopeKind} onAdd={(e) => addTo(path, e, scopeKind)} />}
            </div>
          );
        if (Array.isArray(n.value) && (scope || isTagScope(key) || isStateScope(key) || key?.startsWith("any_") || key?.startsWith("every_") || key?.startsWith("random_") || key === "else_if")) {
          const innerKind: Kind = scope ? scope.inner : key?.startsWith("any_") || key?.startsWith("all_") ? "trigger" : inner;
          const nextScope: "country" | "state" = key?.includes("state") || isStateScope(key) ? "state" : "country";
          const title = scope?.label ?? (isTagScope(key) ? `As ${key}` : isStateScope(key) ? `In state ${key}` : pretty(key ?? ""));
          return (
            <div className="sb-block" key={i}>
              <div className="sb-head">
                <span className="sb-tag">{title}</span>
                {(isTagScope(key) || isStateScope(key)) && !readOnly && (
                  <ValueInput type={isTagScope(key) ? "tag" : "state"} value={key!} list={listFor(isTagScope(key) ? "tag" : "state")} onChange={(v) => emit(update(nodes, path, (l, k) => l.map((c, j) => (j === k ? { ...c, key: v } : c))))} />
                )}
                {remove}
              </div>
              <div className="sb-body">{renderNodes(n.value, path, innerKind, nextScope)}</div>
              {!readOnly && <AddMenu kind={innerKind} scope={nextScope} scopes onAdd={(e) => addTo(path, e, nextScope)} limit={scope?.limit && !n.value.some((c) => c.key === "limit")} onLimit={() => emit(update(nodes, path, (l, k) => l.map((c, j) => (j === k ? { ...c, value: [{ key: "limit", op: "=", value: [] }, ...(c.value as ScriptNode[])] } : c))))} />}
            </div>
          );
        }
        if (entry) {
          return (
            <div className="sb-row" key={i}>
              <span className="sb-label" title={`${explainEntry(entry)}\n(${entry.key})`}>{entry.label}</span>
              {entry.fields ? (
                <div className="sb-fields">
                  {entry.fields.map((f) => renderField(n, path, f))}
                  {Array.isArray(n.value) && entry.fields.filter((f) => f.optional && !(n.value as ScriptNode[]).some((c) => c.key === f.key)).map((f) => (
                    <button key={f.key} className="btn sm ghost" disabled={readOnly} onClick={() => emit(updateChildren(nodes, path, (l) => [...l, { key: f.key, op: "=", value: f.default ?? defaultFor(f.type) }]))}>+ {f.label}</button>
                  ))}
                </div>
              ) : (
                <>
                  {entry.compare && !readOnly && (
                    <select className="input sb-op" value={n.op} onChange={(e) => emit(update(nodes, path, (l, k) => l.map((c, j) => (j === k ? { ...c, op: e.target.value } : c))))}>
                      <option value=">">more than</option>
                      <option value="<">less than</option>
                      <option value="=">equals</option>
                    </select>
                  )}
                  <ValueInput type={entry.value ?? "text"} value={typeof n.value === "string" ? n.value : ""} readOnly={readOnly} list={listFor(entry.value ?? "text")}
                    onChange={(v) => emit(update(nodes, path, (l, k) => l.map((c, j) => (j === k ? { ...c, value: v } : c))))} />
                </>
              )}
              {remove}
            </div>
          );
        }
        // unknown entry: still editable
        if (Array.isArray(n.value))
          return (
            <div className="sb-block sb-raw" key={i}>
              <div className="sb-head"><span className="sb-tag mono">{key ?? "{ }"}</span>{remove}</div>
              <div className="sb-body">{renderNodes(n.value, path, inner, scopeKind)}</div>
              {!readOnly && <AddMenu kind={inner} scope={scopeKind} onAdd={(e) => addTo(path, e, scopeKind)} />}
            </div>
          );
        return (
          <div className="sb-row sb-raw" key={i}>
            <span className="sb-label mono" title="Not in the button list, so it is shown as written">{key ?? ""}{n.op !== "=" ? ` ${n.op}` : ""}</span>
            <ValueInput type="text" value={typeof n.value === "string" ? n.value : ""} readOnly={readOnly} onChange={(v) => emit(update(nodes, path, (l, k) => l.map((c, j) => (j === k ? { ...c, value: v } : c))))} />
            {remove}
          </div>
        );
      })}
    </>
  );

  return (
    <div className="sb">
      {Object.entries(lists).map(([t, vals]) => (
        <datalist key={t} id={`${uid}-${t}`}>{vals!.map((x) => <option key={x} value={x} />)}</datalist>
      ))}
      {!nodes.length && <div className="muted sb-empty">{placeholder ?? "Nothing yet."}</div>}
      {renderNodes(nodes, [], kind, "country")}
      {!readOnly && <AddMenu kind={kind} scope="country" scopes onAdd={(e) => addTo([], e, "country")} />}
      {!readOnly && (
        <div className="sb-foot">
          <button className="btn sm ghost" onClick={() => setAsText(true)} title="Edit the script as text"><Type size={12} /> Edit as text</button>
        </div>
      )}
    </div>
  );
}

function AddMenu({ kind, scope, onAdd, scopes, limit, onLimit }: { kind: Kind; scope: "country" | "state"; onAdd: (e: CatalogEntry | { scope: string }) => void; scopes?: boolean; limit?: boolean; onLimit?: () => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hot, setHot] = useState<CatalogEntry | null>(null);
  const items = CATALOG.filter((c) => c.kind === kind && (c.scope === scope || c.scope === "any") && (!q || c.label.toLowerCase().includes(q.toLowerCase()) || c.key.includes(q.toLowerCase())));
  const stateItems = scope === "country" ? CATALOG.filter((c) => c.kind === kind && c.scope === "state" && (!q || c.label.toLowerCase().includes(q.toLowerCase()))) : [];
  const groups = [...new Set(items.map((c) => c.group))];
  const scopeItems = scopes ? SCOPES.filter((s) => s.kind === kind && (!q || s.label.toLowerCase().includes(q.toLowerCase()))) : [];
  if (!open)
    return (
      <div className="sb-add">
        <button className="btn sm" onClick={() => setOpen(true)}><Plus size={13} /> Add {kind === "effect" ? "an effect" : "a condition"}</button>
        {limit && <button className="btn sm ghost" onClick={onLimit}>+ Condition (limit)</button>}
      </div>
    );
  const pick = (fn: () => void) => {
    fn();
    setOpen(false);
    setQ("");
  };
  return (
    <div className="sb-menu">
      <div className="sb-menuhead">
        <input className="input" autoFocus placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)} />
        <button className="btn sm ghost" onClick={() => setOpen(false)}>Close</button>
      </div>
      <div className="sb-menulist">
        {groups.map((g) => (
          <div key={g}>
            <div className="eyebrow">{g}</div>
            {items.filter((c) => c.group === g).map((c) => (
              <button key={c.key} className="sb-item" title={c.help ?? c.key} onMouseEnter={() => setHot(c)} onFocus={() => setHot(c)} onClick={() => pick(() => onAdd(c))}>{c.label}</button>
            ))}
          </div>
        ))}
        {!!stateItems.length && (
          <div>
            <div className="eyebrow">In a state (adds a state block)</div>
            {stateItems.map((c) => (
              <button key={c.key} className="sb-item" onMouseEnter={() => setHot(c)} onFocus={() => setHot(c)} onClick={() => pick(() => onAdd(c))}>{c.label}</button>
            ))}
          </div>
        )}
        {!!scopeItems.length && (
          <div>
            <div className="eyebrow">Structure</div>
            {scopeItems.map((s) => (
              <button key={s.key} className="sb-item" title={s.help} onClick={() => pick(() => onAdd({ scope: s.key }))}>{s.label}</button>
            ))}
            {kind === "effect" && <button className="sb-item" onClick={() => pick(() => onAdd({ scope: "GER" }))}>Do this as another country…</button>}
          </div>
        )}
        {hot && (
          <div className="sb-help">
            <div>{explainEntry(hot)}</div>
            <pre className="mono">{printScript([newNode(hot) as ScriptNode])}</pre>
          </div>
        )}
        {!items.length && !stateItems.length && !scopeItems.length && <div className="muted" style={{ padding: 8 }}>Nothing matches. Use “Edit as text” for anything not in the list.</div>}
      </div>
    </div>
  );
}

