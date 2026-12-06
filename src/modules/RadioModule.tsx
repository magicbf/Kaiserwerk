// Music & radio: make a radio station of your own songs. MP3 (or WAV, OGG, M4A) files are converted to the
// game's Ogg format here; the station gets a name, a picture and its own entry in the in-game music player.
import { ImageIcon, Music, Pause, Play, Plus, Trash2, Upload, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toBase64 } from "../../shared/flag";
import { albumTexture, settingsFile, slugId, songPath, stationFile, stationTexts, albumSprite, type PlayWhen, type Song, type Station } from "../../shared/radio";
import { IconPicker, RADIO_ART, type PickResult } from "../components/IconPicker";
import { fmtTime, toOgg } from "../lib/audio";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";

const b64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function RadioModule() {
  const p = useProject();
  const editable = !!p.mod;
  const stations = useMemo(() => {
    const out: Station[] = [];
    for (const [rel, t] of modFilesUnder(p, "music/")) {
      if (!rel.endsWith(".kwradio.json")) continue;
      try {
        out.push(JSON.parse(t) as Station);
      } catch { /* ignore a damaged file */ }
    }
    return out;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const [st, setSt] = useState<Station | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [art, setArt] = useState<string | null>(null); // base64 of a new picture
  const [oggs, setOggs] = useState<Record<string, Uint8Array>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const artNames = useMemo(() => (st && !isNew ? [albumSprite(st.id)] : []), [st, isNew]);
  const artUrls = useSprites(artNames, ["interface/kaiserwerk_radio_art.gfx"]);

  const open = (s: Station, fresh: boolean) => {
    setSt(structuredClone(s));
    setIsNew(fresh);
    setArt(null);
    setOggs({});
    setErr(null);
    stop();
  };
  const stop = () => {
    audio.current?.pause();
    setPlaying(null);
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || !st) return;
    setErr(null);
    let cur = st;
    for (const f of [...files]) {
      try {
        setBusy(`Converting ${f.name}…`);
        const { bytes, seconds } = await toOgg(f, (d) => setBusy(`Converting ${f.name}… ${Math.round(d * 100)}%`));
        const base = slugId(f.name.replace(/\.[^.]+$/, ""));
        const n = cur.songs.length + 1;
        const file = `${base}.ogg`;
        const song: Song = { name: `${cur.id || "kwr"}_${n}_${base}`.slice(0, 60), title: f.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " "), file, volume: 0.65, when: "always", tag: "", seconds };
        cur = { ...cur, songs: [...cur.songs, song] };
        setOggs((o) => ({ ...o, [file]: bytes }));
        setSt(cur);
      } catch (e) {
        setErr(String(e instanceof Error ? e.message : e));
      }
    }
    setBusy(null);
  };

  const setSong = (i: number, patch: Partial<Song>) => setSt((s) => (s ? { ...s, songs: s.songs.map((x, k) => (k === i ? { ...x, ...patch } : x)) } : s));

  const play = (s: Song) => {
    if (!st) return;
    if (playing === s.file) return stop();
    const bytes = oggs[s.file] ?? (p.current(songPath(st.id, s.file)) ? b64ToBytes(p.current(songPath(st.id, s.file))!) : null);
    if (!bytes) return;
    stop();
    const a = (audio.current ??= new Audio());
    a.src = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: "audio/ogg" }));
    a.onended = () => setPlaying(null);
    void a.play();
    setPlaying(s.file);
  };

  const save = () => {
    if (!st || !editable) return;
    const id = isNew ? slugId(st.title) : st.id;
    const taken = isNew && stations.some((x) => x.id === id);
    if (taken) return setErr("A station with that name already exists in this mod. Pick another name.");
    const fixed: Station = { ...st, id, songs: st.songs.map((s, i) => (isNew ? { ...s, name: `${id}_${i + 1}_${slugId(s.file.replace(/\.ogg$/, ""))}`.slice(0, 60) } : s)) };
    const files: Record<string, string | null> = { ...stationTexts(fixed) };
    for (const s of fixed.songs) {
      const b = oggs[s.file];
      if (b) files[songPath(id, s.file)] = toBase64(b);
    }
    if (art) files[albumTexture(id)] = art;
    // songs removed from the list leave their files behind otherwise
    for (const old of stations.find((x) => x.id === id)?.songs ?? []) if (!fixed.songs.some((s) => s.file === old.file)) files[songPath(id, old.file)] = null;
    p.apply(`${isNew ? "Add" : "Change"} radio station ${fixed.title}`, files);
    setSt(fixed);
    setIsNew(false);
    setOggs({});
    setArt(null);
    setErr(null);
  };

  const remove = (s: Station) => {
    const files: Record<string, string | null> = { [albumTexture(s.id)]: null };
    for (const k of Object.keys(stationTexts(s))) files[k] = null;
    for (const x of s.songs) files[songPath(s.id, x.file)] = null;
    p.apply(`Remove radio station ${s.title}`, files);
    setSt(null);
  };

  const onPick = (r: PickResult) => {
    setPicking(false);
    const dds = Object.entries(r.files).find(([k]) => k.endsWith(".dds"));
    if (dds) setArt(dds[1]);
  };

  void settingsFile;
  void stationFile;
  const total = st?.songs.reduce((n, s) => n + s.seconds, 0) ?? 0;

  return (
    <div className="page wide">
      <div className="eyebrow">Content</div>
      <h2>Music &amp; radio</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview).</p>}
      <p className="lead" style={{ marginTop: 0 }}>Make a radio station of your own songs. Drop in MP3 files; they are converted to the game's format here, on your computer. The station is added to the mod you have open. For a music-only mod, create a fresh mod and only use this page.</p>
      <div className="charlayout" style={{ gridTemplateColumns: "260px minmax(420px, 1fr)" }}>
        <div className="card">
          <div className="row between"><h3>Your stations</h3><button className="btn primary sm" disabled={!editable} onClick={() => open({ id: "", title: "", songs: [] }, true)}><Plus size={13} /> New</button></div>
          <div className="charcountrylist">
            {stations.map((s) => (
              <button key={s.id} className={st?.id === s.id && !isNew ? "on" : ""} onClick={() => open(s, false)}><Music size={13} /> {s.title} <span className="muted">{s.songs.length}</span></button>
            ))}
            {!stations.length && <p className="muted">None yet.</p>}
          </div>
        </div>

        <div className="card chared">
          {!st && <p className="muted">Pick a station or make a new one.</p>}
          {st && (
            <>
              <div className="row between">
                <h3>{isNew ? "New radio station" : st.title}</h3>
                {!isNew && <button className="btn sm ghost" onClick={() => remove(st)}><Trash2 size={13} /> Delete station</button>}
              </div>
              <div className="field"><label>Station name</label><div className="val"><input className="input" value={st.title} onChange={(e) => setSt({ ...st, title: e.target.value })} placeholder="Kaiser Radio" /></div></div>
              <div className="field"><label>Picture</label><div className="val">
                <span className="radiopic">{art ? <span className="muted" style={{ fontSize: 11 }}>New picture ready</span> : artUrls.get(albumSprite(st.id)) ? <img src={artUrls.get(albumSprite(st.id))} alt="" /> : <ImageIcon size={20} />}</span>
                <button className="btn sm" onClick={() => setPicking(true)}>{art || !isNew ? "Change picture" : "Make a picture"}</button>
              </div></div>

              <div className="eyebrow">Songs ({st.songs.length}{total ? `, ${fmtTime(total)}` : ""})</div>
              {st.songs.map((s, i) => (
                <div key={s.file + i} className="songrow">
                  <button className="iconbtn" onClick={() => play(s)} aria-label="Play">{playing === s.file ? <Pause size={14} /> : <Play size={14} />}</button>
                  <input className="input" value={s.title} onChange={(e) => setSong(i, { title: e.target.value })} />
                  <span className="muted" style={{ fontSize: 11 }}>{fmtTime(s.seconds)}</span>
                  <label className="muted" style={{ fontSize: 11 }} title="Volume">vol <input type="range" min={0.1} max={1} step={0.05} value={s.volume} onChange={(e) => setSong(i, { volume: Number(e.target.value) })} style={{ width: 70 }} /></label>
                  <select className="input" style={{ width: "auto" }} value={s.when} onChange={(e) => setSong(i, { when: e.target.value as PlayWhen })}>
                    <option value="always">Always</option><option value="peace">In peace</option><option value="war">At war</option>
                  </select>
                  <input className="input" style={{ width: 62 }} placeholder="TAG" title="Only for this country (optional)" value={s.tag} onChange={(e) => setSong(i, { tag: e.target.value.toUpperCase().slice(0, 3) })} />
                  <button className="iconbtn" aria-label="Remove song" onClick={() => setSt({ ...st, songs: st.songs.filter((_, k) => k !== i) })}><X size={13} /></button>
                </div>
              ))}
              <label className="btn sm" style={{ cursor: "pointer", display: "inline-flex", gap: 6, marginTop: 8 }}>
                <Upload size={13} /> Add songs (MP3, WAV, OGG, M4A)
                <input type="file" accept="audio/*,.mp3,.ogg,.wav,.m4a,.flac" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
              </label>
              {busy && <div className="muted" style={{ fontSize: 12 }}>{busy}</div>}
              {err && <div className="bad" style={{ fontSize: 12 }}>{err}</div>}
              <p className="muted" style={{ fontSize: 11.5 }}>Only use music you made or have the right to use in a mod you share.</p>
              <button className="btn primary" style={{ display: "block", marginTop: 8 }} disabled={!editable || !st.title.trim() || !st.songs.length || !!busy} onClick={save}>{isNew ? "Add station to my mod" : "Save changes"}</button>
            </>
          )}
        </div>
      </div>
      {picking && <IconPicker kind={RADIO_ART} current="" suggestName={st?.title || "radio"} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  );
}
