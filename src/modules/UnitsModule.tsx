// Units & divisions: division templates (click a grid to place battalions, see width, manpower and equipment as you go)
// and unit types (edit the numbers of a battalion, or make a new one from an existing one).
import { Copy, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { addEntry, setValue } from "../../shared/edit";
import {
  oobNames, parseSubUnits, parseTemplates, removeTemplate, templateRefs, templateStats, upsertTemplate, type Slot, type SubUnit, type Template,
} from "../../shared/divisions";
import { locToText } from "../../shared/loc";
import { humanKey } from "../../shared/modifiers";
import { setLocKey } from "../../shared/stateEdit";
import { api } from "../lib/api";
import { useCountryOps } from "../lib/countryOps";
import { modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";

const LOC_FILE = "localisation/english/replace/kaiserwerk_units_l_english.yml";
const UNIT_FILE = "common/units/kaiserwerk_units.txt";
const LAND = new Set(["infantry", "armored", "other"]);
const COLS = 5, ROWS = 5;

type Pick = { support: boolean; x: number; y: number } | null;

function useUnits() {
  const { settings } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [units, setUnits] = useState<(SubUnit & { file: string })[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!game) return;
    let live = true;
    (async () => {
      const files = (await api.gameListFiles(game, "common/units").catch(() => [] as string[])).filter((r) => /^common\/units\/[^/]+\.txt$/i.test(r.split("\\").join("/")));
      const mine = modFilesUnder(p, "common/units/");
      const all = new Set([...files.map((f) => f.split("\\").join("/")), ...[...mine.keys()].filter((r) => /^common\/units\/[^/]+\.txt$/i.test(r))]);
      const out: (SubUnit & { file: string })[] = [];
      for (const rel of all) {
        const text = mine.get(rel) ?? (await api.gameReadFile(game, rel).catch(() => ""));
        for (const u of parseSubUnits(text)) if (LAND.has(u.mapIcon)) out.push({ ...u, file: rel });
      }
      if (!live) return;
      setUnits(out);
      const ids = out.flatMap((u) => [u.id, `${u.id}_short`]);
      const got = await api.locGet(game, "english", ids).catch(() => ({} as Record<string, string>));
      const lab: Record<string, string> = {};
      for (const u of out) lab[u.id] = locToText(got[u.id] ?? p.current(LOC_FILE)?.match(new RegExp(`^\\s*${u.id}:\\d*\\s*"(.*)"`, "m"))?.[1] ?? "") || humanKey(u.id);
      if (live) setLabels(lab);
    })();
    return () => { live = false; };
  }, [game, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  return { units, byId, labels };
}

function Grid({ t, byId, labels, onPick }: { t: Template; byId: Map<string, SubUnit>; labels: Record<string, string>; onPick: (p: Pick) => void }) {
  const at = (s: Slot[], x: number, y: number) => s.find((q) => q.x === x && q.y === y);
  const cell = (s: Slot | undefined, support: boolean, x: number, y: number) => (
    <button key={`${support}-${x}-${y}`} className={`dcell ${s ? "on" : ""} ${support ? "sup" : ""}`} title={s ? labels[s.unit] ?? s.unit : "Empty"} onClick={() => onPick({ support, x, y })}>
      {s ? (byId.get(s.unit)?.abbreviation ?? s.unit.slice(0, 3).toUpperCase()) : <Plus size={12} />}
    </button>
  );
  return (
    <div className="dgridwrap">
      <div>
        <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Battalions (front line)</div>
        <div className="dgrid" style={{ gridTemplateColumns: `repeat(${COLS}, 52px)` }}>
          {Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => cell(at(t.regiments, x, y), false, x, y)))}
        </div>
      </div>
      <div>
        <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Support</div>
        <div className="dgrid" style={{ gridTemplateColumns: "52px" }}>
          {Array.from({ length: ROWS }, (_, y) => cell(at(t.support, 0, y), true, 0, y))}
        </div>
      </div>
    </div>
  );
}

export function UnitsModule() {
  const { loadMap, map } = useApp();
  const p = useProject();
  const world = useWorld();
  const ops = useCountryOps();
  const { units, byId, labels } = useUnits();
  useEffect(() => { if (!map) loadMap(); }, [map, loadMap]);
  const [tab, setTab] = useState<"templates" | "types">("templates");
  const editable = !!p.mod;

  // ---- templates
  const [tag, setTag] = useState("");
  const [find, setFind] = useState("");
  const [files, setFiles] = useState<{ rel: string; text: string }[]>([]);
  const [sel, setSel] = useState<{ rel: string; name: string } | null>(null);
  const [draft, setDraft] = useState<Template | null>(null);
  const [target, setTarget] = useState("");
  const [picking, setPicking] = useState<Pick>(null);
  const [q, setQ] = useState("");
  const [note, setNote] = useState<string | null>(null);

  const countries = useMemo(() => {
    const s = find.trim().toLowerCase();
    return (world?.countries ?? []).filter((c) => !s || c.tag.toLowerCase().includes(s) || c.name.toLowerCase().includes(s)).slice(0, 60);
  }, [world, find]);

  useEffect(() => {
    if (!tag) return;
    let live = true;
    (async () => {
      const hist = await ops.historyFile(tag);
      const text = hist ? await p.effective(hist) : "";
      const rels = oobNames(text).map((n) => `history/units/${n}.txt`);
      const got: { rel: string; text: string }[] = [];
      for (const rel of rels) {
        const t = await p.effective(rel).catch(() => "");
        if (t) got.push({ rel, text: t });
      }
      if (live) setFiles(got);
    })();
    return () => { live = false; };
  }, [tag, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => files.flatMap((f) => parseTemplates(f.text).map((t) => ({ rel: f.rel, t }))), [files]);
  const mineFiles = new Set([...modFilesUnder(p, "history/units/").keys()]);
  const stats = useMemo(() => (draft ? templateStats(draft, byId) : null), [draft, byId]);

  const open = (rel: string, t: Template) => { setSel({ rel, name: t.name }); setDraft(structuredClone(t)); setTarget(rel); setNote(null); };
  const startNew = () => {
    setSel(null);
    setTarget(files[0]?.rel ?? `history/units/${tag}_kaiserwerk.txt`);
    setDraft({ name: "New division", namesGroup: "", regiments: [{ unit: "infantry", x: 0, y: 0 }], support: [], extra: "" });
    setNote(null);
  };
  const setCell = (pk: NonNullable<Pick>, unit: string | null) => {
    if (!draft) return;
    const key = pk.support ? "support" : "regiments";
    const rest = draft[key].filter((s) => !(s.x === pk.x && s.y === pk.y));
    setDraft({ ...draft, [key]: unit ? [...rest, { unit, x: pk.x, y: pk.y }] : rest });
    setPicking(null);
    setQ("");
  };

  const save = async () => {
    if (!draft || !tag) return;
    const rel = target;
    const base = files.find((f) => f.rel === rel)?.text ?? "";
    const next = upsertTemplate(base, draft, sel?.rel === rel ? sel.name : undefined);
    const patch: Record<string, string> = { [rel]: next };
    if (!files.length) {
      // a country without any order of battle: give it one
      const hist = await ops.historyFile(tag);
      if (hist) patch[hist] = addEntry(await p.effective(hist), [], "set_oob", `"${rel.replace(/^history\/units\//, "").replace(/\.txt$/, "")}"`);
    }
    p.apply(`Division template ${draft.name}`, patch);
    setSel({ rel, name: draft.name });
    setNote("Saved in your mod.");
  };
  const del = () => {
    if (!sel) return;
    const text = files.find((f) => f.rel === sel.rel)?.text ?? "";
    const n = templateRefs(text, sel.name);
    if (n && !confirm(`${n} division${n > 1 ? "s" : ""} in this country start from "${sel.name}". The game will complain if the template is gone. Delete it anyway?`)) return;
    p.apply(`Remove division template ${sel.name}`, { [sel.rel]: removeTemplate(text, sel.name) });
    setSel(null);
    setDraft(null);
  };

  const pickList = useMemo(() => {
    const s = q.trim().toLowerCase();
    return units
      .filter((u) => (picking?.support ? u.support : !u.support) && (!s || u.id.includes(s) || (labels[u.id] ?? "").toLowerCase().includes(s)))
      .sort((a, b) => (labels[a.id] ?? a.id).localeCompare(labels[b.id] ?? b.id));
  }, [units, picking, q, labels]);

  // ---- unit types
  const [uq, setUq] = useState("");
  const [usel, setUsel] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const cur = units.find((u) => u.id === usel) ?? null;
  const shownUnits = useMemo(() => {
    const s = uq.trim().toLowerCase();
    return units.filter((u) => !s || u.id.includes(s) || (labels[u.id] ?? "").toLowerCase().includes(s)).sort((a, b) => (labels[a.id] ?? a.id).localeCompare(labels[b.id] ?? b.id));
  }, [units, uq, labels]);
  const numbers = useMemo(() => {
    if (!cur) return [] as [string, number][];
    const out: [string, number][] = [];
    for (const m of cur.raw.matchAll(/^\t\t([a-z_0-9]+)\s*=\s*(-?\d+(?:\.\d+)?)\s*(?:#.*)?$/gim)) if (!/^(priority|ai_priority)$/.test(m[1])) out.push([m[1], Number(m[2])]);
    return out;
  }, [cur]);
  const setStat = async (u: SubUnit & { file: string }, key: string, v: number) => {
    const base = await p.effective(u.file);
    const next = setValue(base, ["sub_units", u.id, key], v);
    if (next !== base) p.apply(`${labels[u.id] ?? u.id}: ${humanKey(key)}`, { [u.file]: next });
  };
  const makeUnit = () => {
    if (!cur || !newName.trim()) return;
    const id = "kw_" + (newName.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "unit");
    if (byId.has(id)) { setNote("A unit with that name already exists."); return; }
    const abbr = newName.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "NEW";
    let body = cur.raw.replace(/^\t[a-z_0-9]+(\s*=\s*\{)/i, `\t${id}$1`).replace(/(abbreviation\s*=\s*)"[^"]*"/i, `$1"${abbr}"`).replace(/(\bactive\s*=\s*)no\b/i, "$1yes");
    body = body.replace(/\r/g, "");
    const existing = p.current(UNIT_FILE) ?? "";
    const text = existing.trim()
      ? existing.replace(/\}\s*$/, `\n${body}\n}\n`)
      : `# Written by Kaiserwerk: unit types made from existing ones.\nsub_units = {\n${body}\n}\n`;
    p.apply(`New unit ${newName}`, { [UNIT_FILE]: text, [LOC_FILE]: setLocKey(p.current(LOC_FILE) ?? "", "english", id, newName.trim()) });
    setUsel(id);
    setNewName("");
    setNote(`Made ${newName.trim()}. It is available from the start; use it in a division template.`);
  };

  const barMax = 40;
  return (
    <div className="page">
      <div className="eyebrow">Content</div>
      <h2>Units &amp; divisions</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview) to change units. You can still browse the game's.</p>}
      <div className="tabs" style={{ marginBottom: 12 }}>
        <button className={tab === "templates" ? "on" : ""} onClick={() => setTab("templates")}>Division templates</button>
        <button className={tab === "types" ? "on" : ""} onClick={() => setTab("types")}>Unit types</button>
      </div>

      {tab === "templates" && (
        <div className="charlayout">
          <div className="card charcountries">
            <input className="input" placeholder="Find a country" value={find} onChange={(e) => setFind(e.target.value)} />
            <div className="charcountrylist">
              {countries.map((c) => (
                <button key={c.tag} className={tag === c.tag ? "on" : ""} onClick={() => { setTag(c.tag); setSel(null); setDraft(null); }}>
                  <span className="dot" style={{ background: `rgb(${c.color.join(",")})` }} /> {c.name} <span className="muted mono">{c.tag}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="card charlist">
            {!tag ? <p className="muted">Choose a country on the left.</p> : (
              <>
                <div className="row between">
                  <h3>{world?.countries.find((c) => c.tag === tag)?.name ?? tag}</h3>
                  <button className="btn primary sm" disabled={!editable} onClick={startNew}><Plus size={13} /> New template</button>
                </div>
                {list.map(({ rel, t }) => (
                  <button key={rel + t.name} className={`charcard ${sel?.rel === rel && sel.name === t.name ? "on" : ""}`} onClick={() => open(rel, t)}>
                    <span className="charname">{t.name}</span>
                    <span className="muted charrole">{t.regiments.length} battalions + {t.support.length} support · {rel.replace("history/units/", "").replace(".txt", "")}{mineFiles.has(rel) ? " · in your mod" : ""}</span>
                  </button>
                ))}
                {!list.length && <p className="muted">This country has no division templates in the game. Make one with the button above.</p>}
              </>
            )}
          </div>
          <div className="card chared">
            {!draft ? <p className="muted">Pick a template, or make a new one.</p> : (
              <>
                <div className="field"><label>Name</label><div className="val"><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div></div>
                <Grid t={draft} byId={byId} labels={labels} onPick={setPicking} />
                {stats && (
                  <div className="dstats">
                    <div><b>{stats.width}</b><span className="muted">combat width</span>
                      <div className="dbar"><i style={{ width: `${Math.min(100, (stats.width / barMax) * 100)}%` }} /></div>
                    </div>
                    <div><b>{stats.manpower.toLocaleString()}</b><span className="muted">men</span></div>
                    <div><b>{stats.org}</b><span className="muted">organisation (avg.)</span></div>
                    <div><b>{stats.cols}×{stats.rows}</b><span className="muted">footprint</span></div>
                  </div>
                )}
                {stats && !!Object.keys(stats.need).length && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                    Equipment: {Object.entries(stats.need).map(([k, v]) => `${v} ${humanKey(k).toLowerCase()}`).join(", ")}
                  </div>
                )}
                {files.length > 1 && (
                  <div className="field"><label>Goes into</label><div className="val">
                    <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>{files.map((f) => <option key={f.rel} value={f.rel}>{f.rel.replace("history/units/", "")}</option>)}</select>
                  </div></div>
                )}
                <div className="row" style={{ gap: 8, marginTop: 12 }}>
                  <button className="btn primary" disabled={!editable || !draft.name.trim() || !draft.regiments.length} onClick={() => void save()}>{sel ? "Save changes" : "Add to my mod"}</button>
                  {sel && <button className="btn" disabled={!editable} onClick={() => { setSel(null); setDraft({ ...draft, name: draft.name + " copy" }); }}><Copy size={13} /> Save as a copy</button>}
                  {sel && <button className="btn ghost" disabled={!editable} onClick={del}><Trash2 size={13} /> Delete</button>}
                </div>
                {note && <div className="muted" style={{ marginTop: 8 }}>{note}</div>}
              </>
            )}
          </div>
        </div>
      )}

      {tab === "types" && (
        <div className="charlayout" style={{ gridTemplateColumns: "280px minmax(360px, 1fr)" }}>
          <div className="card charcountries">
            <input className="input" placeholder={`Find a unit (${units.length})`} value={uq} onChange={(e) => setUq(e.target.value)} />
            <div className="charcountrylist">
              {shownUnits.map((u) => (
                <button key={u.id} className={usel === u.id ? "on" : ""} onClick={() => { setUsel(u.id); setNote(null); }}>
                  {labels[u.id] ?? u.id} <span className="muted mono">{u.abbreviation}</span>{u.file === UNIT_FILE && <span className="pill">yours</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="card chared">
            {!cur ? <p className="muted">Pick a unit type on the left.</p> : (
              <>
                <h3>{labels[cur.id] ?? cur.id} <span className="muted mono" style={{ fontSize: 12 }}>{cur.id}</span></h3>
                <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>{cur.support ? "Support company" : "Battalion"} · {cur.file.replace("common/units/", "")}{modFilesUnder(p, "common/units/").has(cur.file) ? " · changed in your mod" : ""}</div>
                <div className="unitstats">
                  {numbers.map(([k, v]) => (
                    <label key={k} className="skill">{humanKey(k)}
                      <input type="number" className="input" disabled={!editable} step={Math.abs(v) < 5 && !Number.isInteger(v) ? 0.01 : 1} defaultValue={v} key={cur.id + k + v}
                        onBlur={(e) => e.target.value !== "" && Number(e.target.value) !== v && void setStat(cur, k, Number(e.target.value))} />
                    </label>
                  ))}
                </div>
                {!!Object.keys(cur.need).length && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Needs: {Object.entries(cur.need).map(([k, v]) => `${v} ${humanKey(k).toLowerCase()}`).join(", ")}</div>}
                <div className="eyebrow" style={{ marginTop: 16 }}>Make a new unit from this one</div>
                <div className="row" style={{ gap: 8 }}>
                  <input className="input" placeholder="Name, e.g. Kaiser Grenadiers" value={newName} onChange={(e) => setNewName(e.target.value)} />
                  <button className="btn primary" disabled={!editable || !newName.trim()} onClick={makeUnit}>Make it</button>
                </div>
                {note && <div className="muted" style={{ marginTop: 8 }}>{note}</div>}
              </>
            )}
          </div>
        </div>
      )}

      {picking && (
        <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && setPicking(null)}>
          <div className="modal" style={{ width: 460 }}>
            <div className="modal-head"><h3>{picking.support ? "Support company" : "Battalion"}</h3><button className="iconbtn" onClick={() => setPicking(null)} aria-label="Close"><X size={16} /></button></div>
            <div style={{ padding: 12 }}>
              <input className="input" autoFocus placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="unitpicklist">
                <button onClick={() => setCell(picking, null)}><span className="muted">Empty this slot</span></button>
                {pickList.map((u) => (
                  <button key={u.id} onClick={() => setCell(picking, u.id)}>
                    <b className="mono" style={{ width: 40 }}>{u.abbreviation}</b> {labels[u.id] ?? u.id}
                    <span className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>width {u.combatWidth} · {u.manpower} men</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
