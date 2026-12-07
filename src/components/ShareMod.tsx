// Share the mod: a zip for friends, and everything needed for the Steam Workshop. Nothing is uploaded from here;
// the Workshop part writes the files and a script, and you run it with your own Steam login.
import { Check, CircleAlert, Copy, ImageUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { setValue } from "../../shared/edit";
import { toBase64 } from "../../shared/flag";
import { getBlock, getStr, items, parse } from "../../shared/script";
import { describeMod, HOI4_APPID, readiness, suggestTags, uploadScript, workshopVdf } from "../../shared/workshop";
import { makeZip } from "../../shared/zip";
import { guideSections, guideText } from "../../shared/guide";
import { api } from "../lib/api";
import { isBinary, modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { useModSummary } from "./ModSummary";

const fromB64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const SIDE = /\.kw[a-z]+\.json$|^kaiserwerk\//i;

export function ShareMod() {
  const p = useProject();
  const game = useApp().settings.gamePath;
  const sum = useModSummary();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const desc = p.mod ? p.current("descriptor.mod") ?? "" : "";
  const b = parse(desc);
  const name = getStr(b, "name") ?? p.mod?.name ?? "My mod";
  const version = getStr(b, "version") ?? "1.0";
  const folder = (p.mod?.path ?? "").split(/[\\/]/).filter(Boolean).pop() ?? "mod";
  const tags = items(getBlock(b, "tags"));
  const hasThumb = p.current("thumbnail.png") != null;
  const checks = readiness(desc, hasThumb, modFilesUnder(p, "").size);

  // ---- Workshop text
  const [text, setText] = useState("");
  const [note, setNote] = useState("First release");
  const [vis, setVis] = useState<0 | 1 | 2 | 3>(2);
  const [pid, setPid] = useState(() => localStorage.getItem(`kw-pid-${folder}`) ?? "");
  useEffect(() => { if (!text) setText(describeMod(name, sum)); }, [name, sum]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { localStorage.setItem(`kw-pid-${folder}`, pid.trim()); }, [pid, folder]);

  const zip = async () => {
    if (!p.mod || !game) return;
    setBusy(true);
    setMsg(null);
    try {
      const files = new Map<string, Uint8Array>();
      const enc = new TextEncoder();
      for (const [rel, t] of modFilesUnder(p, "")) {
        if (SIDE.test(rel)) continue;
        files.set(`${folder}/${rel}`, isBinary(rel) ? fromB64(t) : enc.encode(t));
      }
      if (!files.has(`${folder}/descriptor.mod`)) files.set(`${folder}/descriptor.mod`, enc.encode(desc));
      // the launcher descriptor next to the folder, with a relative path, so the zip unpacks straight into the game's mod folder
      const outer = desc.split(/\r?\n/).filter((l) => l.trim() && !/^\s*path\s*=/.test(l)).join("\n") + `\npath="mod/${folder}"\n`;
      files.set(`${folder}.mod`, enc.encode(outer));
      const z = await makeZip(files);
      const file = `${folder}-${version.replace(/[^\w.\-]+/g, "_")}.zip`;
      const base = await api.exportFiles(game, [
        { path: `${folder}/${file}`, content: toBase64(z), base64: true },
        { path: `${folder}/HOW_TO_SHARE.txt`, content: guideText({ name, folder, zip: file, modPath: p.mod.path }) },
      ]);
      setMsg(`Zip made: ${base}\\${folder}\\${file}. Friends unpack it into Documents\\Paradox Interactive\\Hearts of Iron IV\\mod.`);
    } catch (e) {
      setMsg(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  const prepare = async () => {
    if (!p.mod || !game) return;
    setBusy(true);
    setMsg(null);
    try {
      const vdf = workshopVdf({ contentFolder: p.mod.path, preview: `${p.mod.path}/thumbnail.png`, title: name, description: text, changeNote: note, visibility: vis, publishedFileId: pid });
      const base = await api.exportFiles(game, [
        { path: `${folder}/workshop/workshop.vdf`, content: vdf },
        { path: `${folder}/workshop/upload.cmd`, content: uploadScript("workshop.vdf") },
        { path: `${folder}/workshop/description.txt`, content: text },
        { path: `${folder}/HOW_TO_SHARE.txt`, content: guideText({ name, folder, zip: `${folder}-${version.replace(/[^w.-]+/g, "_")}.zip`, modPath: p.mod.path }) },
      ]);
      setMsg(`Workshop files written to ${base}\\${folder}\\workshop.`);
    } catch (e) {
      setMsg(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  // ---- thumbnail
  const cv = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const draw = (c: HTMLCanvasElement) => {
    const g = c.getContext("2d")!;
    c.width = c.height = 512;
    const bg = g.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, "#1b2a3d");
    bg.addColorStop(1, "#0b121b");
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 512);
    if (img) {
      const k = Math.max(512 / img.width, 512 / img.height);
      g.drawImage(img, (512 - img.width * k) / 2, (512 - img.height * k) / 2, img.width * k, img.height * k);
    }
    const band = g.createLinearGradient(0, 330, 0, 512);
    band.addColorStop(0, "rgba(8,12,18,0)");
    band.addColorStop(1, "rgba(8,12,18,.92)");
    g.fillStyle = band;
    g.fillRect(0, 330, 512, 182);
    g.strokeStyle = "#c9a24a";
    g.lineWidth = 6;
    g.strokeRect(10, 10, 492, 492);
    g.fillStyle = "#f2e6c4";
    g.textAlign = "center";
    let size = 54;
    g.font = `700 ${size}px Georgia, serif`;
    while (g.measureText(name).width > 440 && size > 20) g.font = `700 ${--size}px Georgia, serif`;
    g.fillText(name, 256, 470);
  };
  useEffect(() => { if (cv.current) draw(cv.current); }, [img, name]); // eslint-disable-line react-hooks/exhaustive-deps
  const onImage = (f: File | undefined) => {
    if (!f) return;
    const u = URL.createObjectURL(f);
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = u;
  };
  const useThumb = async () => {
    if (!cv.current) return;
    const blob = await new Promise<Blob | null>((r) => cv.current!.toBlob(r, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    p.apply("Workshop picture", { "thumbnail.png": toBase64(bytes), "descriptor.mod": setValue(desc, ["picture"], "thumbnail.png", true) });
  };

  const sugg = useMemo(() => suggestTags(sum).filter((t) => !tags.includes(t)), [sum, tags]);
  if (!p.mod) return null;
  const ready = checks.every((c) => c.ok);
  const copy = (t: string) => void navigator.clipboard?.writeText(t);

  return (
    <div className="cards" style={{ marginTop: 14 }}>
      <div className="card">
        <h3>Share as a zip</h3>
        <p className="muted" style={{ fontSize: 13 }}>One file with your mod inside, ready for friends or other sites. They unpack it into their HOI4 mod folder.</p>
        <button className="btn primary" disabled={busy || !game} onClick={() => void zip()}>Make a zip</button>
        <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Unsaved changes are included. Saved files stay in your mod folder as before.</div>
      </div>

      <div className="card" style={{ gridColumn: "span 2" }}>
        <h3>Steam Workshop</h3>
        <ul className="list" style={{ marginBottom: 10 }}>
          {checks.map((c) => (
            <li key={c.label}>
              {c.ok ? <Check size={14} color="var(--kw-state-ok, #6fae6a)" /> : <CircleAlert size={14} color="var(--kw-state-warning, #d9a441)" />}
              <span style={{ flex: 1 }}>{c.label}{!c.ok && c.hint ? <span className="muted"> — {c.hint}</span> : null}</span>
            </li>
          ))}
        </ul>
        {!!sugg.length && <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Tags that fit what is in your mod: {sugg.join(", ")}. Add them under Mod details.</div>}

        <div className="row" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div>
            <canvas ref={cv} style={{ width: 200, height: 200, borderRadius: 6 }} />
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <label className="btn sm" style={{ cursor: "pointer", display: "inline-flex", gap: 6 }}><ImageUp size={13} /> Picture
                <input type="file" accept="image/*" hidden onChange={(e) => onImage(e.target.files?.[0])} />
              </label>
              <button className="btn sm primary" onClick={() => void useThumb()}>{hasThumb ? "Replace thumbnail" : "Use as thumbnail"}</button>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 280 }}>
            <div className="eyebrow">Page text (Steam format)</div>
            <textarea className="input script" rows={9} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
            <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <label className="skill">Who can see it
                <select className="input" value={vis} onChange={(e) => setVis(Number(e.target.value) as 0 | 1 | 2 | 3)}>
                  <option value={2}>Only me (private)</option><option value={1}>Friends</option><option value={3}>Unlisted</option><option value={0}>Everyone</option>
                </select>
              </label>
              <label className="skill" style={{ flex: 1 }}>Change note<input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <label className="skill">Workshop id (after the first upload)<input className="input" placeholder="empty for a new item" value={pid} onChange={(e) => setPid(e.target.value.replace(/\D/g, ""))} /></label>
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button className="btn primary" disabled={busy || !game || !ready || p.dirty} onClick={() => void prepare()}>Prepare Workshop upload</button>
          {p.dirty && <span className="muted" style={{ fontSize: 12 }}>Save the mod first (Ctrl+S).</span>}
          {!ready && <span className="muted" style={{ fontSize: 12 }}>Finish the list above first.</span>}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 10, lineHeight: 1.5 }}>
          Kaiserwerk never uploads anything and never sees your Steam password. Two ways to publish:
          <br />1) <b>Paradox launcher</b>: open Mods, find this mod and use its upload option (the wording depends on the launcher version). The picture and text above are what it needs.
          <br />2) <b>steamcmd</b> (experimental, I have not been able to test it against Steam): run <span className="mono">upload.cmd YOUR_STEAM_NAME</span> from the folder Kaiserwerk wrote. steamcmd asks for your password itself.
          After the first upload, paste the item's id into the field above so later runs update it instead of making a new one. App id for HOI4 is <span className="mono">{HOI4_APPID}</span>.
          <button className="btn sm ghost" style={{ marginLeft: 6 }} onClick={() => copy(text)}><Copy size={12} /> Copy page text</button>
        </div>
      </div>
      <div className="card" style={{ gridColumn: "1 / -1" }}>
        <h3>Step by step</h3>
        {guideSections({ name, folder, zip: `${folder}-${version.replace(/[^w.-]+/g, "_")}.zip`, modPath: p.mod.path }).map((sec) => (
          <details key={sec.title} style={{ marginBottom: 8 }} open={sec.title.startsWith("A")}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>{sec.title}</summary>
            <ol style={{ lineHeight: 1.6, margin: "8px 0 0 18px" }}>{sec.steps.map((t) => <li key={t}>{t}</li>)}</ol>
          </details>
        ))}
        <div className="muted" style={{ fontSize: 12 }}>The same steps are saved as HOW_TO_SHARE.txt next to your zip.</div>
      </div>
      {msg && <div className="card" style={{ gridColumn: "1 / -1" }}><span className="mono" style={{ fontSize: 12 }}>{msg}</span></div>}
    </div>
  );
}
