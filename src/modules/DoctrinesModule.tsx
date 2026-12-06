// Doctrines: pick a folder and tracks for a grand doctrine, give it rewards per finished track,
// and build subdoctrines with a chain of rewards. Effects are the same bonus rows used for technologies.
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { emptyReward, FOLDERS, grandFile, parseGrand, parseSubs, subFile, upsert, writeGrand, writeSubs, type Grand, type Sub } from "../../shared/doctrines";
import { locToText, removeLocKey } from "../../shared/loc";
import { humanKey } from "../../shared/modifiers";
import { setLocKey } from "../../shared/stateEdit";
import { BonusEditor } from "../components/BonusEditor";
import { api } from "../lib/api";
import { loadGameDoctrines, type GameDoctrines } from "../lib/doctrines";
import { useProject } from "../lib/project";
import { useApp } from "../lib/store";

const LOC_FILE = "localisation/english/replace/kaiserwerk_doctrines_l_english.yml";
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "doctrine";
const ICONS = ["GFX_doctrine_mobile_warfare_medium", "GFX_doctrine_superior_firepower_medium", "GFX_doctrine_mass_assault_medium", "GFX_doctrine_grand_battleplan_medium", "GFX_doctrine_armored_spearhead_medium"];

type Sel = { kind: "grand" | "sub"; id: string } | null;

export function DoctrinesModule() {
  const { settings, setModule } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [gd, setGd] = useState<GameDoctrines | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [gdraft, setGdraft] = useState<Grand | null>(null);
  const [sdraft, setSdraft] = useState<Sub | null>(null);
  const [nameT, setNameT] = useState("");
  const [descT, setDescT] = useState("");
  const [rewardNames, setRewardNames] = useState<Record<string, string>>({});
  const [from, setFrom] = useState<"grand" | "sub">("grand");
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!game) return;
    let live = true;
    loadGameDoctrines(game).then((d) => live && setGd(d), (e) => live && setErr(String(e)));
    return () => { live = false; };
  }, [game]);

  const mineG = useMemo(() => FOLDERS.flatMap((f) => parseGrand(p.mod ? p.current(grandFile(f.id)) ?? "" : "")), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const mineS = useMemo(() => FOLDERS.flatMap((f) => parseSubs(p.mod ? p.current(subFile(f.id)) ?? "" : "")), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const locText = (k: string) => (k ? locToText(gd?.loc[k] ?? k) : "");
  const trackFolder = (t: string) => gd?.tracks.find((x) => x.id === t)?.folder ?? "land";
  const modLoc = (k: string) => {
    const m = new RegExp(`^\\s*${k}:\\d*\\s*"(.*)"`, "m").exec(p.current(LOC_FILE) ?? "");
    return m ? locToText(m[1]) : "";
  };

  if (!p.mod)
    return (
      <div className="empty"><div className="inner">
        <h2>Doctrines</h2>
        <p>Create or open a mod first.</p>
        <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
      </div></div>
    );

  const open = (s: Sel, g?: Grand, sub?: Sub) => {
    setSel(s);
    setErr(null);
    const gg = g ?? (s?.kind === "grand" ? mineG.find((x) => x.id === s.id) : undefined);
    const ss = sub ?? (s?.kind === "sub" ? mineS.find((x) => x.id === s.id) : undefined);
    setGdraft(gg ? { ...gg, tracks: [...gg.tracks], milestones: [...gg.milestones] } : null);
    setSdraft(ss ? { ...ss, rewards: ss.rewards.map((r) => ({ ...r })) } : null);
    const id = gg?.id ?? ss?.id ?? "";
    setNameT(g || sub ? "" : modLoc(id));
    setDescT(g || sub ? "" : modLoc(`${id}_desc`));
    const rn: Record<string, string> = {};
    for (const r of ss?.rewards ?? []) rn[r.token] = sub ? "" : modLoc(`${ss!.id}_${r.token}`);
    setRewardNames(rn);
  };

  const blankGrand = (): Grand => ({ id: "", folder: "land", name: "", desc: "", icon: ICONS[0], xpCost: 100, xpType: "army", tracks: [], effects: "", milestones: [], extra: "" });
  const blankSub = (): Sub => ({ id: "", track: gd?.tracks.find((t) => t.folder === "land")?.id ?? "infantry", name: "", desc: "", icon: ICONS[4], xpCost: 100, xpType: "army", effects: "", rewards: [0, 1, 2, 3, 4].map(emptyReward), extra: "" });

  const copyGame = async (kind: "grand" | "sub", id: string) => {
    if (kind === "grand") {
      const g = gd!.grands.find((x) => x.id === id)!;
      const nid = "kw_" + slug(id).replace(/^kw_/, "");
      open({ kind, id: nid }, { ...g, id: nid, name: "", desc: "" });
      setNameT(`${locText(g.name)} (mine)`);
      setDescT(locText(g.desc));
    } else {
      const s = gd!.subs.find((x) => x.id === id)!;
      const nid = "kw_" + slug(id).replace(/^kw_/, "");
      open({ kind, id: nid }, undefined, { ...s, id: nid, name: "", desc: "" });
      setNameT(`${locText(s.name)} (mine)`);
      setDescT(locText(s.desc));
      if (game) {
        const got = await api.locGet(game, "english", s.rewards.map((r) => `${id}_${r.token}`)).catch(() => ({} as Record<string, string>));
        setRewardNames(Object.fromEntries(s.rewards.map((r) => [r.token, locToText(got[`${id}_${r.token}`] ?? "").replace(/§./g, "")])));
      }
    }
  };

  const saveGrand = () => {
    const g = gdraft!;
    const id = g.id.trim() || "kw_" + slug(nameT);
    if (!g.tracks.length) { setErr("Pick at least one track."); return; }
    const fixed: Grand = { ...g, id, xpType: FOLDERS.find((f) => f.id === g.folder)?.xp ?? "army", milestones: g.tracks.map((_, i) => g.milestones[i] ?? "") };
    const files: Record<string, string | null> = {};
    for (const f of FOLDERS) {
      let list = mineG.filter((x) => x.folder === f.id && x.id !== (sel?.id ?? id));
      if (f.id === fixed.folder) list = upsert(list, fixed);
      const had = mineG.some((x) => x.folder === f.id);
      if (list.length || had) files[grandFile(f.id)] = list.length ? writeGrand(list) : null;
    }
    let l = setLocKey(p.current(LOC_FILE) ?? "", "english", id, nameT.trim() || id);
    l = setLocKey(l, "english", `${id}_desc`, descT.trim() || nameT.trim() || id);
    if (sel && sel.id !== id) l = removeLocKey(removeLocKey(l, sel.id), `${sel.id}_desc`);
    p.apply(`Save doctrine ${nameT || id}`, { ...files, [LOC_FILE]: l });
    setSel({ kind: "grand", id });
    setGdraft(fixed);
    setErr(null);
  };

  const saveSub = () => {
    const s = sdraft!;
    const id = s.id.trim() || "kw_" + slug(nameT);
    const folder = trackFolder(s.track);
    const fixed: Sub = { ...s, id, xpType: FOLDERS.find((f) => f.id === folder)?.xp ?? "army" };
    const files: Record<string, string | null> = {};
    for (const f of FOLDERS) {
      let list = mineS.filter((x) => trackFolder(x.track) === f.id && x.id !== (sel?.id ?? id));
      if (f.id === folder) list = upsert(list, fixed);
      const had = mineS.some((x) => trackFolder(x.track) === f.id);
      if (list.length || had) files[subFile(f.id)] = list.length ? writeSubs(list) : null;
    }
    let l = p.current(LOC_FILE) ?? "";
    if (sel && sel.id !== id) for (const r of s.rewards) l = removeLocKey(removeLocKey(l, `${sel.id}_${r.token}`), `${sel.id}_${r.token}_desc`);
    l = setLocKey(l, "english", id, nameT.trim() || id);
    l = setLocKey(l, "english", `${id}_desc`, descT.trim() || nameT.trim() || id);
    for (const r of fixed.rewards) {
      l = setLocKey(l, "english", `${id}_${r.token}`, rewardNames[r.token]?.trim() || humanKey(r.token));
      l = setLocKey(l, "english", `${id}_${r.token}_desc`, rewardNames[r.token]?.trim() || humanKey(r.token));
    }
    p.apply(`Save subdoctrine ${nameT || id}`, { ...files, [LOC_FILE]: l });
    setSel({ kind: "sub", id });
    setSdraft(fixed);
    setErr(null);
  };

  const remove = () => {
    if (!sel) return;
    if (sel.kind === "grand") {
      const g = mineG.find((x) => x.id === sel.id);
      const files: Record<string, string | null> = {};
      if (g) { const list = mineG.filter((x) => x.folder === g.folder && x.id !== g.id); files[grandFile(g.folder)] = list.length ? writeGrand(list) : null; }
      p.apply(`Remove doctrine ${sel.id}`, { ...files, [LOC_FILE]: removeLocKey(removeLocKey(p.current(LOC_FILE) ?? "", sel.id), `${sel.id}_desc`) });
    } else {
      const s = mineS.find((x) => x.id === sel.id);
      const files: Record<string, string | null> = {};
      if (s) { const f = trackFolder(s.track); const list = mineS.filter((x) => trackFolder(x.track) === f && x.id !== s.id); files[subFile(f)] = list.length ? writeSubs(list) : null; }
      let l = p.current(LOC_FILE) ?? "";
      for (const k of [sel.id, `${sel.id}_desc`, ...(s?.rewards ?? []).flatMap((r) => [`${sel.id}_${r.token}`, `${sel.id}_${r.token}_desc`])]) l = removeLocKey(l, k);
      p.apply(`Remove subdoctrine ${sel.id}`, { ...files, [LOC_FILE]: l });
    }
    setSel(null); setGdraft(null); setSdraft(null);
  };

  const gameList = (from === "grand" ? gd?.grands ?? [] : gd?.subs ?? []).filter((x) => !q || x.id.toLowerCase().includes(q.toLowerCase()) || locText(x.name).toLowerCase().includes(q.toLowerCase()));
  const folderTracks = (f: string) => gd?.tracks.filter((t) => t.folder === f) ?? [];

  return (
    <div className="page">
      <div className="eyebrow">Content</div>
      <h2>Doctrines</h2>
      <p className="lead">A grand doctrine chooses tracks (like Infantry or Armor) and gives a reward when a track is finished. A subdoctrine sits on one track and gives a chain of rewards. Copy one from the game to start, or build your own.</p>
      {err && <div className="bad" style={{ marginBottom: 8 }}>{err}</div>}
      <div className="modelslayout">
        <div>
          <div className="card chared">
            <div className="eyebrow">Mine</div>
            <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
              <button className="btn sm" onClick={() => { const g = blankGrand(); open({ kind: "grand", id: "" }, g); setNameT(""); setDescT(""); }}><Plus size={13} /> Grand doctrine</button>
              <button className="btn sm" onClick={() => { const s = blankSub(); open({ kind: "sub", id: "" }, undefined, s); setNameT(""); setDescT(""); setRewardNames({}); }}><Plus size={13} /> Subdoctrine</button>
            </div>
            {!mineG.length && !mineS.length && <div className="muted" style={{ fontSize: 12 }}>Nothing yet.</div>}
            {mineG.map((g) => <button key={g.id} className={`donor ${sel?.id === g.id && sel.kind === "grand" ? "on" : ""}`} style={{ width: "100%" }} onClick={() => open({ kind: "grand", id: g.id })}>{modLoc(g.id) || g.id}<span className="muted"> · grand · {FOLDERS.find((f) => f.id === g.folder)?.label}</span></button>)}
            {mineS.map((s) => <button key={s.id} className={`donor ${sel?.id === s.id && sel.kind === "sub" ? "on" : ""}`} style={{ width: "100%" }} onClick={() => open({ kind: "sub", id: s.id })}>{modLoc(s.id) || s.id}<span className="muted"> · sub · {humanKey(s.track)}</span></button>)}
          </div>
          <div className="card chared" style={{ marginTop: 14 }}>
            <div className="eyebrow">Copy one from the game</div>
            <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
              <button className={`pill selectable ${from === "grand" ? "on" : ""}`} onClick={() => setFrom("grand")}>Grand doctrines</button>
              <button className={`pill selectable ${from === "sub" ? "on" : ""}`} onClick={() => setFrom("sub")}>Subdoctrines</button>
            </div>
            <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="donorlist" style={{ maxHeight: 240, marginTop: 6 }}>
              {!gd && <div className="muted" style={{ fontSize: 12 }}>Reading the game's doctrines…</div>}
              {gameList.map((x) => <button key={x.id} className="donor" onClick={() => copyGame(from, x.id)}>{locText(x.name)}<span className="muted"> · {x.id}</span></button>)}
            </div>
          </div>
        </div>

        <div className="card chared">
          {!sel && <div className="muted">Pick or start a doctrine on the left.</div>}
          {sel && (gdraft || sdraft) && (
            <>
              <div className="eyebrow">{gdraft ? "Grand doctrine" : "Subdoctrine"}</div>
              <div className="field"><label>Name</label><div className="val"><input className="input" value={nameT} onChange={(e) => setNameT(e.target.value)} /></div></div>
              <div className="field"><label>Description</label><div className="val"><textarea className="input" rows={3} value={descT} onChange={(e) => setDescT(e.target.value)} /></div></div>
              <div className="field"><label>Icon</label><div className="val"><input className="input" list="kw-docicons" value={gdraft?.icon ?? sdraft!.icon} onChange={(e) => (gdraft ? setGdraft({ ...gdraft, icon: e.target.value }) : setSdraft({ ...sdraft!, icon: e.target.value }))} /><datalist id="kw-docicons">{ICONS.map((i) => <option key={i} value={i} />)}</datalist></div></div>
              <div className="field"><label>Cost (XP)</label><div className="val"><input type="number" className="input" style={{ width: 90 }} min={0} value={gdraft?.xpCost ?? sdraft!.xpCost} onChange={(e) => (gdraft ? setGdraft({ ...gdraft, xpCost: Number(e.target.value) || 0 }) : setSdraft({ ...sdraft!, xpCost: Number(e.target.value) || 0 }))} /></div></div>

              {gdraft && (
                <>
                  <div className="field"><label>Part of</label><div className="val">
                    <select className="input" value={gdraft.folder} onChange={(e) => setGdraft({ ...gdraft, folder: e.target.value, tracks: [], milestones: [] })}>{FOLDERS.map((f) => <option key={f.id} value={f.id}>{f.label} doctrines</option>)}</select>
                  </div></div>
                  <div className="eyebrow" style={{ marginTop: 10 }}>Tracks</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {folderTracks(gdraft.folder).map((t) => {
                      const on = gdraft.tracks.includes(t.id);
                      return <button key={t.id} className={`pill selectable ${on ? "on" : ""}`} onClick={() => {
                        const i = gdraft.tracks.indexOf(t.id);
                        setGdraft(i >= 0 ? { ...gdraft, tracks: gdraft.tracks.filter((x) => x !== t.id), milestones: gdraft.milestones.filter((_, k) => k !== i) } : { ...gdraft, tracks: [...gdraft.tracks, t.id], milestones: [...gdraft.milestones, ""] });
                      }}>{locText(t.name)}</button>;
                    })}
                  </div>
                  <div className="eyebrow" style={{ marginTop: 10 }}>Effects when chosen</div>
                  <BonusEditor value={gdraft.effects} onCommit={(v) => setGdraft({ ...gdraft, effects: v })} />
                  {gdraft.tracks.map((t, i) => (
                    <div key={t}>
                      <div className="eyebrow" style={{ marginTop: 10 }}>Reward for finishing: {locText(gd?.tracks.find((x) => x.id === t)?.name ?? t)}</div>
                      <BonusEditor value={gdraft.milestones[i] ?? ""} onCommit={(v) => setGdraft({ ...gdraft, milestones: gdraft.tracks.map((_, k) => (k === i ? v : gdraft.milestones[k] ?? "")) })} />
                    </div>
                  ))}
                </>
              )}

              {sdraft && (
                <>
                  <div className="field"><label>Track</label><div className="val">
                    <select className="input" value={sdraft.track} onChange={(e) => setSdraft({ ...sdraft, track: e.target.value })}>
                      {FOLDERS.map((f) => <optgroup key={f.id} label={f.label}>{folderTracks(f.id).map((t) => <option key={t.id} value={t.id}>{locText(t.name)}</option>)}</optgroup>)}
                    </select>
                  </div></div>
                  <div className="eyebrow" style={{ marginTop: 10 }}>Effects when chosen</div>
                  <BonusEditor value={sdraft.effects} onCommit={(v) => setSdraft({ ...sdraft, effects: v })} />
                  <div className="eyebrow" style={{ marginTop: 10 }}>Rewards, in order</div>
                  {sdraft.rewards.map((r, i) => (
                    <div key={r.token + i} className="bonusgroup">
                      <div className="modrow">
                        <span className="muted">{i + 1}</span>
                        <input className="input" style={{ flex: 1 }} placeholder="Name of this reward" value={rewardNames[r.token] ?? ""} onChange={(e) => setRewardNames({ ...rewardNames, [r.token]: e.target.value })} />
                        <button className="iconbtn" aria-label="Remove reward" onClick={() => setSdraft({ ...sdraft, rewards: sdraft.rewards.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>
                      </div>
                      <BonusEditor value={r.text} onCommit={(v) => setSdraft({ ...sdraft, rewards: sdraft.rewards.map((x, k) => (k === i ? { ...x, text: v } : x)) })} />
                    </div>
                  ))}
                  <button className="btn sm" onClick={() => setSdraft({ ...sdraft, rewards: [...sdraft.rewards, emptyReward(sdraft.rewards.length)] })}><Plus size={13} /> Add a reward</button>
                </>
              )}
              <div style={{ display: "flex", gap: 6, marginTop: 14 }}>
                <button className="btn primary" disabled={!nameT.trim()} onClick={gdraft ? saveGrand : saveSub}>Save</button>
                {sel.id && <button className="btn ghost" onClick={remove}><Trash2 size={14} /> Remove</button>}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                Doctrines show in the game's doctrine screen under {gdraft ? "the folder you chose" : "the track you chose"}. Making a whole new track (its own icon and mastery) is not here yet; use the game's tracks. I could not run this in HOI4.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
