// Equipment: copy a rifle, tank, plane or ship from the game into your own line, change its numbers, add better versions,
// and hand it to one of your units. Nothing here needs script.
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { removeValue, setValue } from "../../shared/edit";
import { appendBlock, EQ_RESOURCES, EQ_STATS, EQUIPMENT_FILE, kindOf, newLine, nextVariant, parseEquipment, removeEquipment, setResource, setStat, type EqEntry } from "../../shared/equipment";
import { parseSubUnits } from "../../shared/divisions";
import { locToText, parseLocLines, removeLocKey } from "../../shared/loc";
import { humanKey } from "../../shared/modifiers";
import { setLocKey } from "../../shared/stateEdit";
import { setTechList } from "../../shared/tech";
import { parseTechFile } from "../../shared/tech";
import { modFilesUnder } from "../lib/project";
import { api } from "../lib/api";
import { loadGameEquipment } from "../lib/equipment";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

const LOC_FILE = "localisation/english/replace/kaiserwerk_equipment_l_english.yml";
const UNIT_FILE = "common/units/kaiserwerk_units.txt";
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28);

export function EquipmentModule() {
  const { settings, setModule } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [gameEq, setGameEq] = useState<EqEntry[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [pickId, setPickId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [unit, setUnit] = useState("");
  const [amount, setAmount] = useState(100);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!game) return;
    let live = true;
    loadGameEquipment(game).then((e) => live && setGameEq(e), (e) => live && setErr(String(e)));
    return () => { live = false; };
  }, [game]);

  const src = p.mod ? p.current(EQUIPMENT_FILE) ?? "" : "";
  const mine = useMemo(() => parseEquipment(src), [src]);
  const loc = useMemo(() => new Map(parseLocLines(p.current(LOC_FILE) ?? "")), [p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const gameById = useMemo(() => new Map(gameEq.map((e) => [e.id, e])), [gameEq]);
  const kinds = useMemo(() => ["all", ...[...new Set(gameEq.map((e) => kindOf(e, gameById)))].sort()], [gameEq, gameById]);
  const units = parseSubUnits(p.current(UNIT_FILE) ?? "");

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return gameEq.filter((e) => (kind === "all" || kindOf(e, gameById) === kind) && (!s || e.id.toLowerCase().includes(s) || (names[e.id] ?? "").toLowerCase().includes(s))).slice(0, 120);
  }, [gameEq, kind, q, names, gameById]);

  useEffect(() => {
    if (!game || !shown.length) return;
    let live = true;
    api.locGet(game, "english", shown.map((e) => e.id)).then((got) => live && setNames((n) => ({ ...n, ...Object.fromEntries(Object.entries(got).map(([k, v]) => [k, locToText(v)])) })), () => {});
    return () => { live = false; };
  }, [game, shown]);

  const nameOf = (id: string) => (loc.has(id) ? locToText(loc.get(id)!) : names[id] || humanKey(id));
  const picked = pickId ? gameById.get(pickId) ?? null : null;
  const cur = mine.find((e) => e.id === sel) ?? null;
  const arch = cur ? (cur.isArchetype ? cur : mine.find((e) => e.id === cur.archetype) ?? cur) : null;

  if (!p.mod)
    return (
      <div className="empty"><div className="inner">
        <h2>Equipment</h2>
        <p>Create or open a mod first.</p>
        <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
      </div></div>
    );

  const apply = (label: string, files: Record<string, string | null>) => p.apply(label, files);

  const create = () => {
    if (!picked) return;
    const id = "kw_" + slug(newName || nameOf(picked.id)).replace(/^kw_/, "");
    if (mine.some((e) => e.id === id)) { setErr(`You already have ${id}. Pick another name.`); return; }
    setErr(null);
    const archetype = picked.isArchetype ? picked : gameById.get(picked.archetype) ?? picked;
    let l = setLocKey(p.current(LOC_FILE) ?? "", "english", id, newName.trim() || nameOf(picked.id));
    l = setLocKey(l, "english", `${id}_1`, newName.trim() || nameOf(picked.id));
    l = setLocKey(l, "english", `${id}_short`, newName.trim() || nameOf(picked.id));
    l = setLocKey(l, "english", `${id}_1_short`, newName.trim() || nameOf(picked.id));
    apply(`Add equipment ${id}`, { [EQUIPMENT_FILE]: appendBlock(src, newLine(archetype, picked.isArchetype ? null : picked, id)), [LOC_FILE]: l });
    setSel(`${id}_1`);
    setPickId(null);
    setNewName("");
  };

  const edit = (next: string, label: string) => apply(label, { [EQUIPMENT_FILE]: next });
  const stat = (e: EqEntry, key: string, v: string) => {
    if (v.trim() === "") edit(removeValue(src, ["equipments", e.id, key]), `Reset ${humanKey(key)}`);
    else if (Number.isFinite(Number(v))) edit(setStat(src, e.id, key, Number(v)), `Change ${humanKey(key)} of ${e.id}`);
  };
  const setName = (e: EqEntry, v: string) => {
    let l = setLocKey(p.current(LOC_FILE) ?? "", "english", e.id, v || e.id);
    l = setLocKey(l, "english", `${e.id}_short`, v || e.id);
    apply(`Rename ${e.id}`, { [LOC_FILE]: l });
  };
  const addVersion = () => {
    if (!cur) return;
    const text = nextVariant(mine, cur);
    const id = /^\t(\S+) = \{/.exec(text)![1];
    let l = setLocKey(p.current(LOC_FILE) ?? "", "english", id, `${nameOf(arch!.id)} ${mine.filter((x) => x.archetype === arch!.id).length + 1}`);
    l = setLocKey(l, "english", `${id}_short`, nameOf(arch!.id));
    apply(`Add better version of ${cur.id}`, { [EQUIPMENT_FILE]: appendBlock(src, text), [LOC_FILE]: l });
    setSel(id);
  };
  const remove = () => {
    if (!cur) return;
    const ids = cur.isArchetype ? [cur.id, ...mine.filter((x) => x.archetype === cur.id).map((x) => x.id)] : [cur.id];
    let l = p.current(LOC_FILE) ?? "";
    for (const id of ids) l = removeLocKey(removeLocKey(l, id), `${id}_short`);
    const next = removeEquipment(src, ids);
    apply(`Remove ${cur.id}`, { [EQUIPMENT_FILE]: /^\s*(#.*)?\s*equipments\s*=\s*\{\s*\}\s*$/.test(next) ? null : next, [LOC_FILE]: l });
    setSel(null);
  };
  const giveToUnit = () => {
    if (!cur || !unit) return;
    apply(`Give ${arch!.id} to ${unit}`, { [UNIT_FILE]: setValue(p.current(UNIT_FILE) ?? "", ["sub_units", unit, "need", arch!.id], amount) });
  };

  // Technologies of this mod, and which of them already unlock the selected equipment.
  const techFiles = [...modFilesUnder(p, "common/technologies/")].filter(([r]) => r.endsWith(".txt"));
  const techs = techFiles.flatMap(([file, text]) => parseTechFile(text).techs.map((t) => ({ file, text, t })));
  const unlockers = cur && !cur.isArchetype ? techs.filter((x) => x.t.equipments.includes(cur.id)) : [];
  const toggleTech = (tid: string, on: boolean) => {
    const x = techs.find((q2) => q2.t.id === tid);
    if (!x || !cur) return;
    const ids = on ? [...x.t.equipments, cur.id] : x.t.equipments.filter((e) => e !== cur.id);
    apply(`${on ? "Unlock" : "Stop unlocking"} ${cur.id} with ${tid}`, { [x.file]: setTechList(x.text, tid, "enable_equipments", ids) });
  };
  const lines = mine.filter((e) => e.isArchetype);
  const inherited = (key: string) => (cur && !cur.isArchetype && arch ? arch.stats[key] : undefined);

  return (
    <div className="page">
      <div className="eyebrow">Content</div>
      <h2>Equipment</h2>
      <p className="lead">Copy an equipment line from the game (a rifle, a tank, a plane, a ship), then change its numbers and add better versions. To use it, give it to one of your unit types.</p>
      {err && <div className="bad" style={{ marginBottom: 8 }}>{err}</div>}
      <div className="modelslayout">
        <div>
          <div className="card chared">
            <div className="eyebrow">Start from the game's equipment</div>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "6px 0" }}>
              {kinds.map((k) => <button key={k} className={`pill selectable ${kind === k ? "on" : ""}`} onClick={() => setKind(k)}>{k === "all" ? "All" : humanKey(k)}</button>)}
            </div>
            <input className="input" placeholder="Search (try rifle, light tank, fighter)" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="donorlist" style={{ maxHeight: 260, marginTop: 6 }}>
              {!gameEq.length && <div className="muted" style={{ fontSize: 12 }}>Reading the game's equipment…</div>}
              {shown.map((e) => (
                <button key={e.id} className={`donor ${pickId === e.id ? "on" : ""}`} onClick={() => { setPickId(e.id); setNewName(nameOf(e.id)); }}>
                  {e.isArchetype ? "● " : "   "}{names[e.id] || humanKey(e.id)}<span className="muted"> · {e.id}{e.year ? ` · ${e.year}` : ""}</span>
                </button>
              ))}
            </div>
            {picked && (
              <div style={{ marginTop: 8 }}>
                <div className="dstats" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
                  {Object.entries({ ...(picked.isArchetype ? picked.stats : { ...(gameById.get(picked.archetype)?.stats ?? {}), ...picked.stats }) }).slice(0, 8).map(([k, v]) => <div key={k}><b>{v}</b><span className="muted">{humanKey(k)}</span></div>)}
                </div>
                <div className="field"><label>Name</label><div className="val"><input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} /></div></div>
                <button className="btn primary" onClick={create}><Plus size={14} /> Make my own version</button>
              </div>
            )}
          </div>

          <div className="card chared" style={{ marginTop: 14 }}>
            <div className="eyebrow">My equipment</div>
            {!lines.length && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Nothing yet. Pick something above.</div>}
            {lines.map((a) => (
              <div key={a.id} style={{ marginTop: 6 }}>
                <button className={`donor ${sel === a.id ? "on" : ""}`} style={{ width: "100%" }} onClick={() => setSel(a.id)}>{nameOf(a.id)}<span className="muted"> · {humanKey(a.type)}</span></button>
                {mine.filter((v) => v.archetype === a.id).map((v) => <button key={v.id} className={`donor ${sel === v.id ? "on" : ""}`} style={{ width: "100%", paddingLeft: 24 }} onClick={() => setSel(v.id)}>{nameOf(v.id)}<span className="muted"> · {v.year}</span></button>)}
              </div>
            ))}
          </div>
        </div>

        <div className="card chared">
          {!cur && <div className="muted">Pick one of your equipment on the left to change it.</div>}
          {cur && arch && (
            <>
              <div className="eyebrow">{cur.isArchetype ? "The line" : "A version"}: {cur.id}</div>
              <div className="field"><label>Name</label><div className="val"><input className="input" key={cur.id} defaultValue={nameOf(cur.id)} onBlur={(e) => e.target.value !== nameOf(cur.id) && setName(cur, e.target.value)} /></div></div>
              {!cur.isArchetype && <div className="field"><label>Year</label><div className="val"><input type="number" className="input" style={{ width: 90 }} value={cur.year} onChange={(e) => edit(setValue(src, ["equipments", cur.id, "year"], Number(e.target.value) || 1936), "Change year")} /></div></div>}
              {cur.isArchetype && <p className="muted" style={{ fontSize: 12 }}>This is the base of the line. Numbers set here apply to every version that does not set its own. The versions below it are what factories build.</p>}
              {["Attack", "Defence", "Other"].map((g) => (
                <div key={g}>
                  <div className="eyebrow" style={{ marginTop: 10 }}>{g}</div>
                  {EQ_STATS.filter((s) => s.group === g).map((s) => (
                    <div className="field" key={s.key} style={{ gridTemplateColumns: "150px 1fr" }}>
                      <label>{s.label}</label>
                      <div className="val"><input type="number" className="input" style={{ width: 100 }} step={s.step} key={cur.id + s.key + (cur.stats[s.key] ?? "")} defaultValue={cur.stats[s.key] ?? ""} placeholder={inherited(s.key) !== undefined ? `${inherited(s.key)} (from the line)` : "-"} onBlur={(e) => e.target.value !== String(cur.stats[s.key] ?? "") && stat(cur, s.key, e.target.value)} /></div>
                    </div>
                  ))}
                </div>
              ))}
              <div className="eyebrow" style={{ marginTop: 10 }}>Raw materials per item</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {EQ_RESOURCES.map((r) => (
                  <label key={r} className="muted" style={{ fontSize: 12 }}>{humanKey(r)}<br /><input type="number" className="input" style={{ width: 72 }} min={0} key={cur.id + r + (cur.resources[r] ?? "")} defaultValue={cur.resources[r] ?? ""} placeholder={String((cur.isArchetype ? undefined : arch.resources[r]) ?? "-")} onBlur={(e) => e.target.value !== String(cur.resources[r] ?? "") && (e.target.value === "" ? edit(removeValue(src, ["equipments", cur.id, "resources", r]), "Reset material") : edit(setResource(src, cur.id, r, Number(e.target.value) || 0), "Change material"))} /></label>
                ))}
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
                <button className="btn" onClick={addVersion}><Plus size={14} /> Add a better version</button>
                <button className="btn ghost" onClick={remove}><Trash2 size={14} /> Remove {cur.isArchetype ? "whole line" : "this version"}</button>
              </div>
              <div className="eyebrow" style={{ marginTop: 14 }}>Use it</div>
              {units.length ? (
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <select className="input" style={{ width: "auto" }} value={unit} onChange={(e) => setUnit(e.target.value)}><option value="">Give it to my unit…</option>{units.map((u) => <option key={u.id} value={u.id}>{u.id}</option>)}</select>
                  <input type="number" className="input" style={{ width: 80 }} min={1} value={amount} onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 1))} />
                  <span className="muted" style={{ fontSize: 12 }}>pieces per division</span>
                  <button className="btn" disabled={!unit} onClick={giveToUnit}>Give</button>
                </div>
              ) : <div className="muted" style={{ fontSize: 12 }}>Make a unit type in Units &amp; divisions first, then you can give this equipment to it.</div>}
              {!cur.isArchetype && (
                <>
                  <div className="eyebrow" style={{ marginTop: 14 }}>Unlocked by technology</div>
                  {techs.length ? (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      {unlockers.map((x) => <button key={x.t.id} className="pill selectable on" title="Click to stop unlocking" onClick={() => toggleTech(x.t.id, false)}>{x.t.id} ×</button>)}
                      <select className="input" style={{ width: "auto" }} value="" onChange={(e) => e.target.value && toggleTech(e.target.value, true)}>
                        <option value="">{unlockers.length ? "+ another technology…" : "Unlock with one of my technologies…"}</option>
                        {techs.filter((x) => !unlockers.includes(x)).map((x) => <option key={x.t.id} value={x.t.id}>{x.t.id}</option>)}
                      </select>
                    </div>
                  ) : <div className="muted" style={{ fontSize: 12 }}>Make a technology in Technology &amp; research, then it can unlock this here. (There, the Equipment box also lists this item.)</div>}
                </>
              )}
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>The base item of a line is {arch.id}. Players get an item when a technology unlocks it, or when a country's history starts with it.</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
