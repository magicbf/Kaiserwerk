// Start dates: bookmarks on the "choose a date" screen, with who owns each state, who leads each country
// and which divisions each country starts with on that day.
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { parseCharacters } from "../../shared/characters";
import { locToText, parseLocLines, removeLocKey } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import {
  BOOKMARKS_FILE, DIVISION_PRESETS, bmKey, bmLocFile, countryStartText, emptySituation, historyDate, oobFile, parseBookmarks, parseSituation, startFile, stateOwnerText, writeBookmarks, writeOob,
  type ArmyStart, type Bookmark, type Situation,
} from "../../shared/startdate";
import { BOOKMARK_PICTURE, IconPicker, type PickResult } from "../components/IconPicker";
import { useCountryOps } from "../lib/countryOps";
import { useIdeologies } from "../lib/ideologies";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";
import { useEffect } from "react";

const PIC_GFX = ["interface/countrybookmarks.gfx", "interface/bookmarks.gfx", "interface/kaiserwerk_bookmarks.gfx"];
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24) || "date";
type Tab = "date" | "countries" | "owners" | "leaders" | "armies";

export function StartDatesModule() {
  const { loadMap, map } = useApp();
  const p = useProject();
  const world = useWorld();
  const ops = useCountryOps();
  const ideo = useIdeologies();
  useEffect(() => { if (!map) loadMap(); }, [map, loadMap]);
  const editable = !!p.mod;
  const list = useMemo(() => parseBookmarks(p.current(BOOKMARKS_FILE) ?? ""), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const loc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = (k: string) => locToText(loc.get(k) ?? "");
  const chars = useMemo(() => {
    const out: string[] = [];
    for (const [rel, t] of modFilesUnder(p, "common/characters/")) { try { out.push(...parseCharacters(t).map((c) => c.id)); } catch { /* validator reports it */ } void rel; }
    return out;
  }, [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps

  const [sel, setSel] = useState<string | null>(null);
  const [b, setB] = useState<Bookmark | null>(null);
  const [sit, setSit] = useState<Situation>(emptySituation());
  const [oldSit, setOldSit] = useState<Situation>(emptySituation());
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [blurbs, setBlurbs] = useState<Record<string, string>>({});
  const [isNew, setIsNew] = useState(false);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Tab>("date");
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const pics = useSprites(list.map((x) => x.picture).concat(b?.picture ?? "").filter(Boolean), PIC_GFX);

  const open = (x: Bookmark, fresh: boolean) => {
    const s = fresh ? emptySituation() : parseSituation(p.current(startFile(x.id)));
    setB(structuredClone(x)); setSit(s); setOldSit(s);
    setName(fresh ? "" : text(bmKey(x.id, "name"))); setDesc(fresh ? "" : text(bmKey(x.id, "desc")));
    setBlurbs(Object.fromEntries(x.countries.map((c) => [c.tag, fresh ? "" : text(bmKey(x.id, `${c.tag}_desc`))])));
    setIsNew(fresh); setExtra({}); setSel(x.id); setTab("date"); setMsg(null);
  };
  const startNew = () => open({ id: "", date: "1939.9.1.12", picture: "", defaultCountry: "GER", isDefault: false, countries: [{ tag: "GER", ideology: "fascism", minor: false, ideas: [] }] }, true);
  const set = (patch: Partial<Bookmark>) => setB((c) => (c ? { ...c, ...patch } : c));
  const [y, m, dd, h] = (b?.date ?? "1939.9.1.12").split(".").map((x) => Number(x) || 0);
  const setDate = (yy: number, mm: number, d2: number, hh: number) => set({ date: `${yy}.${mm}.${d2}.${hh}` });

  const save = async () => {
    if (!b || !editable) return;
    setMsg("Saving…");
    let id = b.id;
    if (isNew) { id = slug(name); let n = 2; while (list.some((x) => x.id === id)) id = `${slug(name)}_${n++}`; }
    const bm = { ...b, id };
    const files: Record<string, string | null> = { ...extra };
    let l = p.current(bmLocFile) ?? "";
    l = setLocKey(l, "english", bmKey(id, "name"), name.trim() || id);
    l = setLocKey(l, "english", bmKey(id, "desc"), desc.trim() || " ");
    for (const c of bm.countries) if (!c.minor) l = setLocKey(l, "english", bmKey(id, `${c.tag}_desc`), (blurbs[c.tag] ?? "").trim() || " ");
    files[bmLocFile] = l;
    files[BOOKMARKS_FILE] = writeBookmarks([...list.filter((x) => x.id !== id), bm].sort((a, c) => a.date.localeCompare(c.date)));
    files[startFile(id)] = JSON.stringify(sit);

    // owners on that date
    const stateFile = new Map((world?.states ?? []).map((s) => [s.id, s.file]));
    const touched = new Set([...oldSit.owners.map((o) => o.state), ...sit.owners.map((o) => o.state)]);
    for (const sid of touched) {
      const file = stateFile.get(sid);
      if (!file) continue;
      const tag = sit.owners.find((o) => o.state === sid)?.tag ?? null;
      files[file] = stateOwnerText(files[file] ?? (await p.effective(file)), bm.date, tag, id);
    }
    // leaders and armies per country
    const tags = new Set([...oldSit.leaders.map((x) => x.tag), ...sit.leaders.map((x) => x.tag), ...oldSit.armies.map((x) => x.tag), ...sit.armies.map((x) => x.tag)]);
    for (const tag of tags) {
      const hist = await ops.historyFile(tag);
      if (!hist) continue;
      const army = sit.armies.filter((a) => a.tag === tag);
      const oob = army.length ? `KW_${tag}_${id}` : null;
      files[oobFile(id, tag)] = army.length ? writeOob(army) : null;
      files[hist] = countryStartText(files[hist] ?? (await p.effective(hist)), bm.date, sit.leaders.filter((x) => x.tag === tag), oob, id);
    }
    p.apply(`${isNew ? "Add" : "Change"} start date ${name || id}`, files);
    setB(bm); setOldSit(sit); setIsNew(false); setExtra({}); setSel(id);
    setMsg("Saved in your mod.");
  };
  const remove = () => {
    if (!b) return;
    const files: Record<string, string | null> = { [startFile(b.id)]: null, [BOOKMARKS_FILE]: writeBookmarks(list.filter((x) => x.id !== b.id)) };
    let l = p.current(bmLocFile) ?? "";
    for (const k of [bmKey(b.id, "name"), bmKey(b.id, "desc"), ...b.countries.map((c) => bmKey(b.id, `${c.tag}_desc`))]) l = removeLocKey(l, k);
    files[bmLocFile] = l;
    p.apply(`Remove start date ${b.id}`, files);
    setB(null); setSel(null);
  };
  const onPick = (r: PickResult) => { setPicking(false); set({ picture: r.name }); setExtra((x) => ({ ...x, ...r.files })); };
  const stateName = (id: number) => world?.states.find((s) => s.id === id)?.name ?? "";
  const upd = <K extends keyof Situation>(k: K, i: number, patch: Partial<Situation[K][number]>) => setSit((s) => ({ ...s, [k]: (s[k] as unknown[]).map((x, j) => (j === i ? { ...(x as object), ...patch } : x)) }) as Situation);
  const del = (k: keyof Situation, i: number) => setSit((s) => ({ ...s, [k]: (s[k] as unknown[]).filter((_, j) => j !== i) }) as Situation);
  const [giveFrom, setGiveFrom] = useState("");
  const [giveTo, setGiveTo] = useState("");

  return (
    <div className="page wide">
      <div className="eyebrow">World</div>
      <h2>Start dates</h2>
      <p className="lead">Add your own entries to the "choose a date" screen, and set up the world for that day: who owns which state, who leads, and which armies stand where.</p>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <div className="charlayout" style={{ gridTemplateColumns: "260px minmax(480px, 1fr)" }}>
        <div className="card">
          <div className="row between"><h3>Your dates</h3><button className="btn primary sm" disabled={!editable} onClick={startNew}><Plus size={13} /> New</button></div>
          <div className="charcountrylist">
            {list.map((x) => <button key={x.id} className={sel === x.id ? "on" : ""} onClick={() => open(x, false)}>{text(bmKey(x.id, "name")) || x.id} <span className="muted mono">{historyDate(x.date)}</span></button>)}
            {!list.length && <p className="muted">None yet.</p>}
          </div>
        </div>
        <div className="card chared">
          {!b && <p className="muted">Pick a start date or make a new one.</p>}
          {b && (
            <>
              <div className="bmcard">
                <div className="bmpic">{pics.get(b.picture) ? <img src={pics.get(b.picture)} alt="" /> : <ImageIcon size={28} />}</div>
                <div className="bmtext"><div className="bmdate">{historyDate(b.date).split(".").reverse().join(" / ")}</div><b>{name || "Name of this start date"}</b><div className="muted">{desc || "Describe the situation"}</div></div>
                {!isNew && <button className="btn sm ghost" onClick={remove}><Trash2 size={13} /> Delete</button>}
              </div>
              <div className="tabs">
                {(["date", "countries", "owners", "leaders", "armies"] as Tab[]).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{{ date: "Date & picture", countries: "Countries", owners: "Who owns what", leaders: "Leaders", armies: "Armies" }[t]}</button>)}
              </div>

              {tab === "date" && (
                <>
                  <div className="field"><label>Name</label><div className="val"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="The Fall of France" /></div></div>
                  <div className="field"><label>Text</label><div className="val"><textarea className="input" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} /></div></div>
                  <div className="field"><label>Date</label><div className="val">
                    <input type="number" className="input" style={{ width: 80 }} value={y} onChange={(e) => setDate(Number(e.target.value) || 1936, m, dd, h)} />
                    <select className="input" style={{ width: 70 }} value={m} onChange={(e) => setDate(y, Number(e.target.value), dd, h)}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
                    <select className="input" style={{ width: 70 }} value={dd} onChange={(e) => setDate(y, m, Number(e.target.value), h)}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
                    <span className="muted">year · month · day, at</span>
                    <select className="input" style={{ width: 70 }} value={h} onChange={(e) => setDate(y, m, dd, Number(e.target.value))}>{[0, 6, 12, 18].map((x) => <option key={x} value={x}>{x}:00</option>)}</select>
                  </div></div>
                  <div className="field"><label>Picture</label><div className="val">
                    <button className="btn sm" onClick={() => setPicking(true)}>{b.picture ? "Change picture" : "Choose or upload a picture"}</button>
                    {b.picture && <span className="muted mono">{b.picture}</span>}
                  </div></div>
                  <div className="field"><label>Selected by default</label><div className="val"><label className="check" style={{ margin: 0 }}><input type="checkbox" checked={b.isDefault} onChange={(e) => set({ isDefault: e.target.checked })} /> Start here when the game opens</label></div></div>
                </>
              )}

              {tab === "countries" && (
                <>
                  <p className="muted">The countries shown on the map of this date. The first major one is the default pick.</p>
                  {b.countries.map((c, i) => (
                    <div key={i} className="evopt">
                      <div className="row">
                        <input className="input" style={{ width: 70 }} list="kw-tags" value={c.tag} maxLength={3} onChange={(e) => set({ countries: b.countries.map((x, j) => (j === i ? { ...x, tag: e.target.value.toUpperCase() } : x)) })} />
                        <select className="input" style={{ width: "auto" }} value={c.ideology} onChange={(e) => set({ countries: b.countries.map((x, j) => (j === i ? { ...x, ideology: e.target.value } : x)) })}>{ideo.groupIds.map((g) => <option key={g} value={g}>{g}</option>)}</select>
                        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={c.minor} onChange={(e) => set({ countries: b.countries.map((x, j) => (j === i ? { ...x, minor: e.target.checked } : x)) })} /> Minor</label>
                        <label className="check" style={{ margin: 0 }}><input type="radio" checked={b.defaultCountry === c.tag} onChange={() => set({ defaultCountry: c.tag })} /> Default</label>
                        <button className="iconbtn" onClick={() => set({ countries: b.countries.filter((_, j) => j !== i) })}><Trash2 size={13} /></button>
                      </div>
                      {!c.minor && <textarea className="input" rows={2} placeholder="What this country faces on this date" value={blurbs[c.tag] ?? ""} onChange={(e) => setBlurbs((x) => ({ ...x, [c.tag]: e.target.value }))} />}
                    </div>
                  ))}
                  <button className="btn sm" onClick={() => set({ countries: [...b.countries, { tag: "", ideology: "neutrality", minor: false, ideas: [] }] })}><Plus size={13} /> Add a country</button>
                </>
              )}

              {tab === "owners" && (
                <>
                  <p className="muted">States whose owner differs on this date. Everything not listed keeps its normal owner.</p>
                  <div className="row"><span className="muted">Give every state of</span><input className="input" style={{ width: 70 }} list="kw-tags" value={giveFrom} onChange={(e) => setGiveFrom(e.target.value.toUpperCase())} /><span className="muted">to</span><input className="input" style={{ width: 70 }} list="kw-tags" value={giveTo} onChange={(e) => setGiveTo(e.target.value.toUpperCase())} />
                    <button className="btn sm" disabled={!giveFrom || !giveTo} onClick={() => setSit((s) => ({ ...s, owners: [...s.owners.filter((o) => !world?.states.some((st) => st.owner === giveFrom && st.id === o.state)), ...(world?.states ?? []).filter((st) => st.owner === giveFrom).map((st) => ({ state: st.id, tag: giveTo }))] }))}>Add</button></div>
                  {sit.owners.map((o, i) => (
                    <div key={i} className="row" style={{ marginTop: 6 }}>
                      <input className="input" style={{ width: 90 }} list="kw-states-all" value={o.state || ""} placeholder="State id" onChange={(e) => upd("owners", i, { state: Number(e.target.value) || 0 })} />
                      <span className="muted" style={{ width: 150 }}>{stateName(o.state)}</span>
                      <span className="muted">is owned by</span>
                      <input className="input" style={{ width: 70 }} list="kw-tags" value={o.tag} maxLength={3} onChange={(e) => upd("owners", i, { tag: e.target.value.toUpperCase() })} />
                      <button className="iconbtn" onClick={() => del("owners", i)}><Trash2 size={13} /></button>
                    </div>
                  ))}
                  <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setSit((s) => ({ ...s, owners: [...s.owners, { state: 0, tag: b.defaultCountry }] }))}><Plus size={13} /> Add a state</button>
                </>
              )}

              {tab === "leaders" && (
                <>
                  <p className="muted">Characters you made under Characters &amp; leaders become the leader on this date.</p>
                  {sit.leaders.map((l, i) => (
                    <div key={i} className="row" style={{ marginTop: 6 }}>
                      <input className="input" style={{ width: 70 }} list="kw-tags" value={l.tag} maxLength={3} onChange={(e) => upd("leaders", i, { tag: e.target.value.toUpperCase() })} />
                      <input className="input" list="kw-chars" value={l.character} placeholder="Character" onChange={(e) => upd("leaders", i, { character: e.target.value })} />
                      <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={l.promote} onChange={(e) => upd("leaders", i, { promote: e.target.checked })} /> Leads the country</label>
                      <button className="iconbtn" onClick={() => del("leaders", i)}><Trash2 size={13} /></button>
                    </div>
                  ))}
                  <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setSit((s) => ({ ...s, leaders: [...s.leaders, { tag: b.defaultCountry, character: chars[0] ?? "", promote: true }] }))}><Plus size={13} /> Add a leader</button>
                  <datalist id="kw-chars">{chars.map((c) => <option key={c} value={c} />)}</datalist>
                </>
              )}

              {tab === "armies" && (
                <>
                  <p className="muted">Divisions on the map at the start. Pick a ready-made template, or type the name of a template the country already has.</p>
                  {sit.armies.map((a, i) => (
                    <div key={i} className="evopt">
                      <div className="row">
                        <input className="input" style={{ width: 70 }} list="kw-tags" value={a.tag} maxLength={3} onChange={(e) => upd("armies", i, { tag: e.target.value.toUpperCase() })} />
                        <input className="input" value={a.name} placeholder="Name, e.g. 1st Guards" onChange={(e) => upd("armies", i, { name: e.target.value })} />
                        <button className="iconbtn" onClick={() => del("armies", i)}><Trash2 size={13} /></button>
                      </div>
                      <div className="row">
                        <select className="input" style={{ width: "auto" }} value={DIVISION_PRESETS.some((x) => x.id === a.template) ? a.template : "custom"} onChange={(e) => upd("armies", i, { template: e.target.value === "custom" ? "" : e.target.value })}>
                          {DIVISION_PRESETS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}<option value="custom">Existing template…</option>
                        </select>
                        {!DIVISION_PRESETS.some((x) => x.id === a.template) && <input className="input" value={a.template} placeholder="Template name" onChange={(e) => upd("armies", i, { template: e.target.value })} />}
                        <span className="muted">×</span><input type="number" className="input" style={{ width: 60 }} min={1} value={a.count} onChange={(e) => upd("armies", i, { count: Math.max(1, Number(e.target.value) || 1) })} />
                        <span className="muted">in province</span><input type="number" className="input" style={{ width: 90 }} value={a.province || ""} onChange={(e) => upd("armies", i, { province: Number(e.target.value) || 0 })} />
                      </div>
                      <div className="row"><span className="muted">Experience {a.experience}%</span><input type="range" min={0} max={100} value={a.experience} onChange={(e) => upd("armies", i, { experience: Number(e.target.value) })} />
                        <span className="muted">Equipment {a.equipment}%</span><input type="range" min={0} max={100} value={a.equipment} onChange={(e) => upd("armies", i, { equipment: Number(e.target.value) })} /></div>
                    </div>
                  ))}
                  <button className="btn sm" onClick={() => setSit((s) => ({ ...s, armies: [...s.armies, { tag: b.defaultCountry, template: "kw_infantry", province: 0, count: 1, experience: 30, equipment: 90, name: "" } as ArmyStart] }))}><Plus size={13} /> Add divisions</button>
                </>
              )}

              <div className="row" style={{ marginTop: 14 }}>
                <button className="btn primary" disabled={!editable || (isNew && !name.trim())} onClick={() => void save()}>Save start date</button>
                {msg && <span className="muted">{msg}</span>}
              </div>
            </>
          )}
        </div>
      </div>
      <datalist id="kw-tags">{(world?.countries ?? []).map((c) => <option key={c.tag} value={c.tag}>{c.name}</option>)}</datalist>
      <datalist id="kw-states-all">{(world?.states ?? []).map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}</datalist>
      {picking && <IconPicker kind={BOOKMARK_PICTURE} current={b?.picture ?? ""} suggestName={name || "date"} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  );
}
