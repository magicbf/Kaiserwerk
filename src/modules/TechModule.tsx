// Technology editor: each research folder laid out like the game's tech screen, drag to move,
// everything about a technology in the side panel, and a wizard for new technologies.
import { Lightbulb, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { locToText, parseLocLines } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import * as tx from "../../shared/tech";
import { api } from "../lib/api";
import { modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";
import { ScriptBuilder } from "../components/ScriptBuilder";
import { BonusEditor } from "../components/BonusEditor";
import { EQUIPMENT_FILE, parseEquipment } from "../../shared/equipment";
import { parseSubUnits } from "../../shared/divisions";
import { loadGameEquipment } from "../lib/equipment";
import { FocusList, ScriptBox } from "./FocusModule";
import { CommitInput } from "./StateEditor";

const DIR = "common/technologies/";
const TAGS_FILE = "common/technology_tags/00_technology.txt";
const KW_FILE = `${DIR}kaiserwerk_technologies.txt`;
const LOC_FILE = "localisation/english/replace/kaiserwerk_tech_l_english.yml";
const GX = 92; // one x step
const GY = 42; // one y step (two steps is one year row)
const NODE_H = 54;
const LEDGERS: Record<string, string> = { army: "Land", navy: "Naval", air: "Air", civilian: "Industry & science", "": "Other" };

interface Entry {
  file: string;
  tech: tx.Tech;
  vars: Record<string, number>;
}

const idFromName = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);

export function TechModule({ startNew = false }: { startNew?: boolean }) {
  const { settings, setModule, game: gameInfo } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const editable = !!p.mod;

  const [vanillaFiles, setVanillaFiles] = useState<string[]>([]);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [tagsText, setTagsText] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(startNew);
  useEffect(() => setCreating(startNew), [startNew]);

  useEffect(() => {
    if (game) api.gameListFiles(game, DIR.slice(0, -1)).then(setVanillaFiles).catch((e) => setErr(String(e)));
  }, [game]);

  // Equipment and unit types the technology can unlock: the game's, and the ones made in this mod.
  const [gameEquipment, setGameEquipment] = useState<string[]>([]);
  useEffect(() => { if (game) loadGameEquipment(game).then((e) => setGameEquipment(e.filter((x) => !x.isArchetype).map((x) => x.id)), () => {}); }, [game]);
  const equipmentIds = useMemo(() => [...new Set([...(p.mod ? parseEquipment(p.current(EQUIPMENT_FILE) ?? "").filter((x) => !x.isArchetype).map((x) => x.id) : []), ...gameEquipment])], [gameEquipment, p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const unitIds = useMemo(() => (p.mod ? parseSubUnits(p.current("common/units/kaiserwerk_units.txt") ?? "").map((u) => u.id) : []), [p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps

  const modFiles = useMemo(() => (p.mod ? [...modFilesUnder(p, DIR).keys()].filter((f) => f.endsWith(".txt")) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.mod, p.revision]);
  const files = useMemo(() => [...new Set([...vanillaFiles, ...modFiles])].sort(), [vanillaFiles, modFiles]);

  // Every technology file, the mod's copy where it has one.
  useEffect(() => {
    if (!files.length) return;
    let live = true;
    Promise.all(files.map(async (f) => [f, await p.effective(f)] as const))
      .then((all) => live && setTexts(Object.fromEntries(all)))
      .catch((e) => live && setErr(String(e)));
    p.effective(TAGS_FILE).then((t) => live && setTagsText(t)).catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, p.revision]);

  const entries = useMemo(() => {
    const out: Entry[] = [];
    for (const [file, t] of Object.entries(texts)) {
      try {
        const f = tx.parseTechFile(t);
        for (const tech of f.techs) out.push({ file, tech, vars: f.vars });
      } catch (e) {
        setErr(`${file}: ${e}`);
      }
    }
    return out;
  }, [texts]);
  const byId = useMemo(() => new Map(entries.map((e) => [e.tech.id, e])), [entries]);
  const allIds = useMemo(() => [...byId.keys()].sort(), [byId]);

  const folders = useMemo(() => {
    const declared = tagsText ? tx.parseFolders(tagsText) : [];
    const count = new Map<string, number>();
    for (const e of entries) for (const f of e.tech.folders) count.set(f.name, (count.get(f.name) ?? 0) + 1);
    // Doctrine folders live in common/doctrines now, so hide folders this editor has nothing in.
    const list = declared.filter((f) => count.has(f.name));
    for (const name of count.keys()) if (!list.some((f) => f.name === name)) list.push({ name, ledger: "", dlc: null, withoutDlc: null });
    // Which folders the game shows with the DLCs this install has.
    const owned = new Set([...(gameInfo?.dlcs ?? []).map((d) => d.name), ...(gameInfo?.integratedDlcs ?? [])].map((n) => n.toLowerCase()).filter((n) => !(gameInfo?.disabledDlcs ?? []).some((x) => x.toLowerCase() === n)));
    const has = (d: string) => [...owned].some((n) => n.includes(d.toLowerCase()));
    return list.map((f) => ({ ...f, count: count.get(f.name) ?? 0, active: (!f.dlc || has(f.dlc)) && (!f.withoutDlc || !has(f.withoutDlc)) }));
  }, [tagsText, entries, modFiles.length, gameInfo]);
  const categories = useMemo(() => (tagsText ? tx.parseCategories(tagsText) : []), [tagsText]);

  useEffect(() => {
    if (!folder && folders.length && entries.length) setFolder(folders.find((f) => f.count && f.active)?.name ?? folders[0].name);
  }, [folders, folder, entries.length]);

  // Technologies placed in the open folder.
  const inFolder = useMemo(
    () =>
      entries.flatMap((e) => {
        const at = e.tech.folders.find((f) => f.name === folder);
        return at ? [{ ...e, at }] : [];
      }),
    [entries, folder],
  );
  const inFolderIds = useMemo(() => new Set(inFolder.map((e) => e.tech.id)), [inFolder]);
  const selEntry = sel ? byId.get(sel) : undefined;
  const selTech = selEntry?.tech;

  // Names: the game's text, with the mod's own lines on top.
  const modLoc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.mod, p.revision]);
  useEffect(() => {
    if (!game || !entries.length) return;
    const keys = [...entries.flatMap((e) => [e.tech.id, `${e.tech.id}_desc`]), ...folders.flatMap((f) => [f.name, `${f.name}_desc`])];
    (async () => {
      const got = await api.locGet(game, "english", keys);
      const refs = [...new Set(Object.values(got).flatMap((v) => [...v.matchAll(/\$([A-Za-z0-9_.]+)\$/g)].map((m) => m[1])))];
      const more = refs.length ? await api.locGet(game, "english", refs) : {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(got)) out[k] = v.replace(/\$([A-Za-z0-9_.]+)\$/g, (m, r) => more[r] ?? m);
      setNames(out);
    })().catch(() => {});
  }, [game, entries, folders]);
  const loc = (k: string) => modLoc.get(k) ?? names[k];
  const nameOf = (id: string) => locToText(loc(id) ?? id.replace(/_/g, " "));
  const descOf = (id: string) => locToText(loc(`${id}_desc`) ?? "");

  // y value -> year label, from the files' @year constants.
  const yearOf = useMemo(() => {
    const m = new Map<number, string>();
    for (const e of entries) for (const [k, v] of Object.entries(e.vars)) if (/^@\d{4}$/.test(k) && !m.has(v)) m.set(v, k.slice(1));
    return m;
  }, [entries]);

  const applyFiles = useCallback(
    async (label: string, fns: Record<string, (t: string) => string>) => {
      if (!editable) return false;
      try {
        const out: Record<string, string> = {};
        for (const [file, fn] of Object.entries(fns)) {
          const base = (await p.effective(file).catch(() => "")) || (file === KW_FILE ? tx.newTechFile() : "");
          const next = fn(out[file] ?? base);
          if (next !== base) out[file] = next;
        }
        if (Object.keys(out).length) p.apply(label, out);
        return true;
      } catch (e) {
        setErr(String(e));
        return false;
      }
    },
    [editable, p],
  );
  const edit = (id: string, label: string, fn: (t: string) => string) => {
    const e = byId.get(id);
    if (e) void applyFiles(label, { [e.file]: fn });
  };

  // ---- view: pan, zoom, drag
  const [view, setView] = useState({ x: 60, y: 40, k: 0.85 });
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: "pan" | "node"; id?: string; sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number } | null>(null);

  const bounds = useMemo(() => {
    let minX = 0, maxX = 1, minY = 0, maxY = 0;
    for (const e of inFolder) {
      minX = Math.min(minX, e.at.x);
      maxX = Math.max(maxX, e.at.x + 2);
      minY = Math.min(minY, e.at.y);
      maxY = Math.max(maxY, e.at.y);
    }
    return { minX, maxX, minY, maxY };
  }, [inFolder]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el || !inFolder.length) return;
    const span = (bounds.maxX - bounds.minX + 1) * GX + 80;
    const k = Math.max(0.35, Math.min(1, el.clientWidth / span));
    setView({ x: 70 * k - bounds.minX * GX * k + Math.max(0, (el.clientWidth - span * k) / 2), y: 40 - bounds.minY * GY * k, k });
    setSel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, inFolder.length > 0]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      setView((v) => {
        const k = Math.max(0.2, Math.min(2.5, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [creating, folder]);

  const toGrid = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: Math.round((clientX - r.left - view.x) / view.k / GX - 0.5), y: Math.round((clientY - r.top - view.y) / view.k / GY - 0.3) };
  };
  const onDown = (e: React.PointerEvent, id?: string) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { kind: id && editable ? "node" : "pan", id, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
    if (id) setSel(id);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 4) d.moved = true;
    if (!d.moved) return;
    if (d.kind === "pan") setView((v) => ({ ...v, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy }));
    else if (d.id) setGhost({ id: d.id, ...toGrid(e.clientX, e.clientY) });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind === "node" && d.moved && ghost && d.id && folder) {
      const e = byId.get(d.id)!;
      const at = e.tech.folders.find((f) => f.name === folder)!;
      if (ghost.x !== at.x || ghost.y !== at.y) {
        const id = d.id;
        edit(id, `Move ${id}`, (t) => tx.setTechPosition(t, id, folder, ghost.x, tx.yValue(ghost.y, e.vars)));
      }
    }
    if (d && !d.moved && !d.id) setSel(null);
    setGhost(null);
  };

  // Node geometry: a technology is wide unless another one sits right next to it.
  const posOf = (id: string) => (ghost?.id === id ? ghost : inFolder.find((e) => e.tech.id === id)?.at) ?? { x: 0, y: 0 };
  const occupied = useMemo(() => new Set(inFolder.map((e) => `${e.at.x},${e.at.y}`)), [inFolder]);
  const widthOf = (id: string) => {
    const p0 = posOf(id);
    return occupied.has(`${p0.x + 1},${p0.y}`) && ghost?.id !== id ? GX - 8 : GX * 2 - 8;
  };
  const box = (id: string) => {
    const p0 = posOf(id);
    return { x: p0.x * GX, y: p0.y * GY, w: widthOf(id), h: NODE_H };
  };

  const links = useMemo(() => {
    const out: { from: string; to: string; kind: "path" | "xor" }[] = [];
    for (const e of inFolder) {
      for (const pth of e.tech.paths) if (inFolderIds.has(pth.to)) out.push({ from: e.tech.id, to: pth.to, kind: "path" });
      for (const x of e.tech.xor) if (inFolderIds.has(x) && e.tech.id < x) out.push({ from: e.tech.id, to: x, kind: "xor" });
    }
    return out;
  }, [inFolder, inFolderIds]);

  const rows = useMemo(() => {
    const ys = [...new Set(inFolder.map((e) => e.at.y))].sort((a, b) => a - b);
    // Label a row by the @year constant its technologies use; fall back to the shared table.
    return ys.map((y) => {
      const raw = inFolder.find((e) => e.at.y === y && /^@\d{4}$/.test(e.at.yRaw))?.at.yRaw;
      return { y, label: raw ? raw.slice(1) : (yearOf.get(y) ?? "") };
    });
  }, [inFolder, yearOf]);

  // ---- adding technologies
  const uniqueId = (base: string) => {
    let id = base || "new_technology";
    for (let n = 2; byId.has(id); n++) id = `${base}_${n}`;
    return id;
  };
  const addAfter = async (opts: { name: string; id?: string; folder: string; parent?: string | null; x?: number; y?: number; cost?: number; startYear?: number; category?: string; equipment?: string; bonus?: string; desc?: string }) => {
    const id = uniqueId(opts.id || idFromName(opts.name));
    const parent = opts.parent ? byId.get(opts.parent) : undefined;
    const pAt = parent?.tech.folders.find((f) => f.name === opts.folder);
    const x = opts.x ?? pAt?.x ?? 0;
    const y = opts.y ?? (pAt ? pAt.y + 2 : bounds.maxY + 2);
    // A follow-up's year is the row it lands in, read from its parent's file.
    const parentYear = parent ? Object.entries(parent.vars).find(([k, v]) => v === y && /^@\d{4}$/.test(k))?.[0].slice(1) : undefined;
    const year = parentYear ? Number(parentYear) : (opts.startYear ?? Number(yearOf.get(y) ?? 1936));
    const fns: Record<string, (t: string) => string> = {
      [KW_FILE]: (t) => {
        const vars = tx.parseTechFile(t).vars;
        t = tx.addTech(t, id, tx.newTechText({ id, folder: opts.folder, x, y: tx.yValue(y, vars), cost: opts.cost, startYear: year, category: opts.category }));
        if (opts.equipment) t = tx.setTechList(t, id, "enable_equipments", [opts.equipment]);
        if (opts.bonus?.trim()) t = tx.setBonuses(t, id, opts.bonus);
        return t;
      },
      [LOC_FILE]: (t) => {
        t = setLocKey(t, "english", id, opts.name || id);
        return opts.desc ? setLocKey(t, "english", `${id}_desc`, opts.desc) : t;
      },
    };
    if (parent) {
      const fn = (t: string) => tx.setPaths(t, parent.tech.id, [...parent.tech.paths, { to: id, coeff: 1 }]);
      const prev = fns[parent.file];
      fns[parent.file] = prev ? (t) => fn(prev(t)) : fn;
    }
    if (await applyFiles(`Add technology ${id}`, fns)) {
      setFolder(opts.folder);
      setSel(id);
      setCreating(false);
    }
  };

  const ro = !editable;
  const shownFolders = folders.filter((f) => (names[f.name] ?? f.name).toLowerCase().includes(filter.toLowerCase()) || f.name.includes(filter.toLowerCase()));
  const ledgers = [...new Set(shownFolders.map((f) => f.ledger))];
  const folderName = (f: string) => locToText(loc(f) ?? f.replace(/_/g, " "));

  return (
    <div className="focusview">
      <aside className="filepanel">
        <div className="searchbox static" style={{ margin: 8 }}>
          <Search size={14} />
          <input placeholder="Find a folder" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <button className="btn sm" style={{ margin: "0 8px 8px" }} onClick={() => setCreating(true)}>
          <Lightbulb size={13} /> New technology
        </button>
        <div className="files">
          {ledgers.map((l) => (
            <div key={l}>
              <div className="eyebrow" style={{ padding: "8px 8px 2px" }}>{LEDGERS[l] ?? l}</div>
              {shownFolders
                .filter((f) => f.ledger === l)
                .map((f) => (
                  <button key={f.name} className={`${f.name === folder && !creating ? "on" : ""} ${f.active ? "" : "inactive"}`} onClick={() => { setFolder(f.name); setCreating(false); }}
                    title={f.active ? f.name : `${f.name}: not shown in your game (${f.dlc ? `needs ${f.dlc}` : `replaced by ${f.withoutDlc}`})`}>
                    {folderName(f.name)} <span className="muted" style={{ fontSize: 11 }}>{f.count}</span>
                    {f.dlc && <span className="dlcmark" title={`Needs ${f.dlc}`}>{f.dlc.split(" ").map((w) => w[0]).join("")}</span>}
                    {f.withoutDlc && <span className="dlcmark" title={`Without ${f.withoutDlc}`}>old</span>}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </aside>

      <div className="focusstage">
        {creating ? (
          <NewTechForm
            editable={editable}
            folders={folders.map((f) => ({ name: f.name, label: folderName(f.name) }))}
            folder={folder}
            categories={categories}
            allIds={allIds}
            years={[...yearOf.entries()].filter(([, l]) => Number(l) >= 1936).sort((a, b) => a[0] - b[0])}
            onGoOverview={() => setModule("overview")}
            onCreate={(o) => void addAfter(o)}
            onCancel={() => setCreating(false)}
            parent={sel}
          />
        ) : !inFolder.length ? (
          <div className="empty"><div className="inner"><h2>{folder ? folderName(folder) : "Loading research"}</h2><p>{entries.length ? "No technologies in this folder yet." : `Reading ${files.length} technology files…`}</p></div></div>
        ) : (
          <>
            <svg ref={svgRef} className="focussvg techsvg" onPointerDown={(e) => onDown(e)} onPointerMove={onMove} onPointerUp={onUp}>
              <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                {rows.map((r) => (
                  <g key={r.y} className="trow">
                    <line x1={(bounds.minX - 1) * GX} x2={(bounds.maxX + 1) * GX} y1={r.y * GY + NODE_H / 2} y2={r.y * GY + NODE_H / 2} />
                    {r.label && <text x={(bounds.minX - 0.35) * GX} y={r.y * GY + NODE_H / 2 + 5} textAnchor="end">{r.label}</text>}
                  </g>
                ))}
                {links.map((l) => {
                  const a = box(l.from), b = box(l.to);
                  if (l.kind === "xor") {
                    const x1 = a.x + a.w / 2, y1 = a.y + a.h / 2, x2 = b.x + b.w / 2, y2 = b.y + b.h / 2;
                    return (
                      <g key={`x-${l.from}-${l.to}`} className="fexcl">
                        <line x1={x1} y1={y1} x2={x2} y2={y2} />
                        <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r={9} />
                        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 4} textAnchor="middle">!</text>
                      </g>
                    );
                  }
                  let d: string;
                  if (b.y > a.y + a.h / 2) {
                    const x1 = a.x + Math.min(a.w, b.w) / 2, x2 = b.x + Math.min(a.w, b.w) / 2, y1 = a.y + a.h, y2 = b.y, my = (y1 + y2) / 2;
                    d = `M${x1},${y1} V${my} H${x2} V${y2}`;
                  } else {
                    const right = b.x > a.x;
                    const x1 = right ? a.x + a.w : a.x, x2 = right ? b.x : b.x + b.w;
                    d = `M${x1},${a.y + a.h / 2} H${(x1 + x2) / 2} V${b.y + b.h / 2} H${x2}`;
                  }
                  return <path key={`p-${l.from}-${l.to}`} className="flink tlink" d={d} />;
                })}
                {inFolder.map(({ tech }) => {
                  const b = box(tech.id);
                  const name = nameOf(tech.id);
                  const narrow = b.w < GX;
                  return (
                    <g key={tech.id} className={`tnode ${sel === tech.id ? "sel" : ""} ${ghost?.id === tech.id ? "drag" : ""} ${byId.get(tech.id)?.file.startsWith(DIR) && modFiles.includes(byId.get(tech.id)!.file) ? "mine" : ""}`}
                      transform={`translate(${b.x},${b.y})`} onPointerDown={(e) => onDown(e, tech.id)}>
                      <title>{`${name}\n${tech.id} · ${tech.startYear} · ${Math.round(tech.cost * 100)} days`}</title>
                      <rect width={b.w} height={b.h} rx={3} className="tbox" />
                      <rect x={4} y={4} width={narrow ? b.w - 8 : 46} height={narrow ? 28 : b.h - 8} rx={2} className="ticon" />
                      <text x={narrow ? b.w / 2 : 27} y={narrow ? 23 : b.h / 2 + 6} textAnchor="middle" className="tinit">
                        {(name.match(/\b\w/g) ?? ["?"]).slice(0, 2).join("").toUpperCase()}
                      </text>
                      <foreignObject x={narrow ? 2 : 54} y={narrow ? 32 : 2} width={narrow ? b.w - 4 : b.w - 58} height={narrow ? b.h - 33 : b.h - 4}>
                        <div className={`tname ${narrow ? "small" : ""}`}>{name}</div>
                      </foreignObject>
                      {!narrow && <text x={b.w - 6} y={b.h - 6} textAnchor="end" className="tyear">{tech.startYear}</text>}
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="floating focusbar">
              <span className="muted">{folder && folderName(folder)} · {inFolder.length} technologies</span>
              {editable && folder && (
                <button className="btn sm" onClick={() => void addAfter({ name: "New Technology", folder, parent: sel })} title={sel ? "Add a technology that follows the selected one" : "Add a technology at the bottom"}>
                  <Plus size={13} /> {sel ? "Add follow-up" : "Add technology"}
                </button>
              )}
              <button className="btn sm ghost" onClick={() => setView((v) => ({ ...v, k: Math.min(2.5, v.k * 1.25) }))}><Plus size={14} /></button>
              <button className="btn sm ghost" onClick={() => setView((v) => ({ ...v, k: Math.max(0.2, v.k / 1.25) }))}><Minus size={14} /></button>
            </div>
          </>
        )}
        {err && <div className="floating errbar" onClick={() => setErr(null)}>{err}</div>}
      </div>

      <aside className="inspector">
        {!selTech || !selEntry ? (
          <>
            <div className="eyebrow">Research folder</div>
            <h2>{folder ? folderName(folder) : "Technology"}</h2>
            {folder && <div className="sub mono">{folder}</div>}
            {folder && descOf(folder) && <section className="muted">{descOf(folder)}</section>}
            <section className="muted">
              Click a technology to edit it. Drag empty space to pan, scroll to zoom{editable ? ", and drag a technology to move it" : ""}.
              {!editable && " Open a mod to make changes; the game's files stay read only."}
            </section>
          </>
        ) : (
          <>
            <div className="eyebrow">Technology{editable ? " · editing" : ""}</div>
            <h2>
              {editable ? <CommitInput value={nameOf(selTech.id)} onCommit={(v) => p.apply(`Name of ${selTech.id}`, { [LOC_FILE]: setLocKey(p.current(LOC_FILE) ?? "", "english", selTech.id, v) })} /> : nameOf(selTech.id)}
            </h2>
            <div className="sub mono">{selTech.id} · {selEntry.file.slice(DIR.length)}</div>
            <div className="field"><label>Description</label><div className="val">
              {editable ? <ScriptBox value={descOf(selTech.id)} onCommit={(v) => p.apply(`Description of ${selTech.id}`, { [LOC_FILE]: setLocKey(p.current(LOC_FILE) ?? "", "english", `${selTech.id}_desc`, v) })} /> : <span className="muted">{descOf(selTech.id) || "—"}</span>}
            </div></div>
            <div className="numgrid">
              <label><span>Research cost</span><CommitInput type="number" width={64} value={selTech.cost} onCommit={(v) => edit(selTech.id, `Cost of ${selTech.id}`, (t) => tx.setTechValue(t, selTech.id, "research_cost", Math.max(0, Number(v) || 0)))} /></label>
              <label><span>Base days</span><span className="mono">{Math.round(selTech.cost * 100)}</span></label>
              <label><span>Year</span><CommitInput type="number" width={64} value={selTech.startYear} onCommit={(v) => edit(selTech.id, `Year of ${selTech.id}`, (t) => tx.setTechValue(t, selTech.id, "start_year", Math.round(Number(v) || 1936)))} /></label>
              {folder && selTech.folders.some((f) => f.name === folder) && (() => {
                const at = selTech.folders.find((f) => f.name === folder)!;
                const move = (x: number, y: number) => edit(selTech.id, `Move ${selTech.id}`, (t) => tx.setTechPosition(t, selTech.id, folder, x, tx.yValue(y, selEntry.vars)));
                return (
                  <>
                    <label><span>Column</span><CommitInput type="number" width={64} value={at.x} onCommit={(v) => move(Number(v) || 0, at.y)} /></label>
                    <label><span>Row</span>
                      <select className="input" style={{ width: 80 }} disabled={ro} value={at.y} onChange={(e) => move(at.x, Number(e.target.value))}>
                        {(() => {
                          // This file's own @year constants name the rows.
                          const own = new Map(Object.entries(selEntry.vars).filter(([k]) => /^@\d{4}$/.test(k)).map(([k, v]) => [v, k.slice(1)] as const));
                          return [...new Set([...own.keys(), at.y])].sort((a, b) => a - b).map((y) => <option key={y} value={y}>{own.get(y) ?? yearOf.get(y) ?? `row ${y}`}</option>);
                        })()}
                      </select>
                    </label>
                  </>
                );
              })()}
            </div>
            <div className="field"><label>Shown in</label><div className="val" style={{ fontSize: 12 }}>{selTech.folders.map((f) => folderName(f.name)).join(", ") || "no folder"}</div></div>
            <section>
              <div className="eyebrow">Leads to</div>
              <FocusList label="next tech" ids={selTech.paths.map((x) => x.to)} all={allIds.filter((x) => x !== selTech.id)} readOnly={ro}
                onChange={(ids) => edit(selTech.id, `Paths of ${selTech.id}`, (t) => tx.setPaths(t, selTech.id, ids.map((to) => selTech.paths.find((x) => x.to === to) ?? { to, coeff: 1 })))} />
            </section>
            <section>
              <div className="eyebrow">Also requires</div>
              <FocusList label="required tech" ids={selTech.dependencies} all={allIds.filter((x) => x !== selTech.id)} readOnly={ro}
                onChange={(ids) => edit(selTech.id, `Requirements of ${selTech.id}`, (t) => tx.setDependencies(t, selTech.id, ids))} />
            </section>
            <section>
              <div className="eyebrow">Mutually exclusive with</div>
              <FocusList label="exclusive tech" ids={selTech.xor} all={allIds.filter((x) => x !== selTech.id)} readOnly={ro}
                onChange={(ids) => edit(selTech.id, `Exclusions of ${selTech.id}`, (t) => tx.setTechList(t, selTech.id, "XOR", ids))} />
            </section>
            <section>
              <div className="eyebrow">Research categories</div>
              <FocusList label="category" ids={selTech.categories} all={categories} readOnly={ro}
                onChange={(ids) => edit(selTech.id, `Categories of ${selTech.id}`, (t) => tx.setTechList(t, selTech.id, "categories", ids))} />
            </section>
            <section>
              <div className="eyebrow">Unlocks</div>
              <div className="field"><label>Equipment</label>
                <FocusList label="equipment" ids={selTech.equipments} all={equipmentIds} readOnly={ro} onChange={(ids) => edit(selTech.id, `Equipment of ${selTech.id}`, (t) => tx.setTechList(t, selTech.id, "enable_equipments", ids))} />
              </div>
              <div className="field"><label>Units</label>
                <FocusList label="unit" ids={selTech.subunits} all={unitIds} readOnly={ro} onChange={(ids) => edit(selTech.id, `Units of ${selTech.id}`, (t) => tx.setTechList(t, selTech.id, "enable_subunits", ids))} />
              </div>
            </section>
            <section>
              <div className="eyebrow">Bonuses and effects</div>
              <BonusEditor value={selTech.bonuses} readOnly={ro} onCommit={(v) => edit(selTech.id, `Bonuses of ${selTech.id}`, (t) => tx.setBonuses(t, selTech.id, v))} />
            </section>
            <section>
              <div className="eyebrow">Researchable when</div>
              <ScriptBuilder kind="trigger" suggestions={{ tech: allIds }} value={selTech.allow} readOnly={ro} placeholder="Always researchable." onCommit={(v) => edit(selTech.id, `Availability of ${selTech.id}`, (t) => tx.setTechBlock(t, selTech.id, "allow", v))} />
            </section>
            <section>
              <div className="eyebrow">AI interest</div>
              <ScriptBox value={selTech.aiWillDo} readOnly={ro} placeholder="factor = 1" onCommit={(v) => edit(selTech.id, `AI weight of ${selTech.id}`, (t) => tx.setTechBlock(t, selTech.id, "ai_will_do", v))} />
            </section>
            {editable && (
              <button className="btn sm danger" onClick={() => { const id = selTech.id; setSel(null); edit(id, `Delete ${id}`, (t) => tx.removeTech(t, id)); }}>
                <Trash2 size={13} /> Delete technology
              </button>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function NewTechForm(props: {
  editable: boolean;
  folders: { name: string; label: string }[];
  folder: string | null;
  categories: string[];
  allIds: string[];
  years: [number, string][];
  parent: string | null;
  onGoOverview: () => void;
  onCancel: () => void;
  onCreate: (o: { name: string; id: string; folder: string; parent: string | null; y?: number; cost: number; startYear: number; category?: string; equipment?: string; bonus: string; desc: string }) => void;
}) {
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [desc, setDesc] = useState("");
  const [folder, setFolder] = useState(props.folder ?? props.folders[0]?.name ?? "");
  const [parent, setParent] = useState(props.parent ?? "");
  const [row, setRow] = useState(props.years.find(([, l]) => l === "1936")?.[0] ?? 2);
  const [cost, setCost] = useState(1.5);
  const [category, setCategory] = useState("");
  const [equipment, setEquipment] = useState("");
  const [bonus, setBonus] = useState("");
  const realId = idTouched ? id : idFromName(name);
  const year = Number(props.years.find(([y]) => y === row)?.[1] ?? 1936);
  const parentOk = !parent || props.allIds.includes(parent);
  const idOk = /^[a-z0-9_]+$/i.test(realId) && !props.allIds.includes(realId);

  if (!props.editable)
    return (
      <div className="empty"><div className="inner">
        <h2>New technology</h2>
        <p>A new technology goes into your mod. Create or open one first.</p>
        <button className="btn primary" onClick={props.onGoOverview}>Go to Overview</button>
      </div></div>
    );
  return (
    <div className="techwiz">
      <div className="card">
        <h2 style={{ marginTop: 0 }}>New technology</h2>
        <p className="muted">It goes into your mod's own technology file, with its name in your mod's text. You can change everything later in the folder view.</p>
        <div className="formgrid">
          <label>Name<input className="input" autoFocus value={name} placeholder="Improved Rifles" onChange={(e) => setName(e.target.value)} /></label>
          <label>Id<input className="input mono" value={realId} onChange={(e) => { setIdTouched(true); setId(e.target.value); }} />
            {!idOk && realId && <span className="warn">{props.allIds.includes(realId) ? "That id is taken" : "Use letters, digits and _"}</span>}
          </label>
          <label className="wide">Description<textarea className="input script" rows={2} style={{ whiteSpace: "normal" }} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <label>Research folder
            <select className="input" value={folder} onChange={(e) => setFolder(e.target.value)}>
              {props.folders.map((f) => <option key={f.name} value={f.name}>{f.label}</option>)}
            </select>
          </label>
          <label>Comes after (optional)
            <input className="input mono" list="kw-tech-ids" value={parent} placeholder="infantry_weapons1" onChange={(e) => setParent(e.target.value)} />
            <datalist id="kw-tech-ids">{props.allIds.map((x) => <option key={x} value={x} />)}</datalist>
            {!parentOk && <span className="warn">No technology with that id</span>}
          </label>
          <label>Year row
            <select className="input" value={row} onChange={(e) => setRow(Number(e.target.value))}>
              {props.years.map(([y, l]) => <option key={y} value={y}>{l}</option>)}
            </select>
          </label>
          <label>Research cost<input className="input" type="number" step={0.25} min={0} value={cost} onChange={(e) => setCost(Number(e.target.value))} />
            <span className="muted" style={{ fontSize: 11 }}>{Math.round(cost * 100)} days at base speed</span>
          </label>
          <label>Category (optional)
            <input className="input mono" list="kw-tech-cats" value={category} onChange={(e) => setCategory(e.target.value)} />
            <datalist id="kw-tech-cats">{props.categories.map((x) => <option key={x} value={x} />)}</datalist>
          </label>
          <label>Unlocks equipment (optional)<input className="input mono" list="kw-eqids" value={equipment} placeholder="infantry_equipment_3" onChange={(e) => setEquipment(e.target.value)} /></label>
          <label className="wide">Bonuses (optional)
            <BonusEditor value={bonus} onCommit={setBonus} />
          </label>
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn" onClick={props.onCancel}>Cancel</button>
          <button className="btn primary" disabled={!name.trim() || !idOk || !parentOk || !folder}
            onClick={() => props.onCreate({ name: name.trim(), id: realId, folder, parent: parent || null, y: parent ? undefined : row, cost, startYear: year, category: category || undefined, equipment: equipment.trim() || undefined, bonus, desc })}>
            Create technology
          </button>
        </div>
      </div>
    </div>
  );
}
