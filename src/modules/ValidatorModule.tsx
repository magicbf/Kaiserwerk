// Validator: checks the open mod for the mistakes that crash the game, make it skip a file,
// or show raw keys instead of text. Runs on its own whenever the mod changes.
import { AlertTriangle, CheckCircle2, CircleX, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { parseFocusFile } from "../../shared/focus";
import { parseStateFile } from "../../shared/hoi4";
import { parseLocLines } from "../../shared/loc";
import { parseFolders, parseTechFile } from "../../shared/tech";
import { parseSubUnits } from "../../shared/divisions";
import { EQUIPMENT_FILE, parseEquipment } from "../../shared/equipment";
import { loadGameEquipment } from "../lib/equipment";
import { checkExtras } from "../../shared/validateExtras";
import * as v from "../../shared/validate";
import type { ModuleId } from "../lib/store";
import { api } from "../lib/api";
import { isBinary, modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";

const SCRIPT_EXT = /\.(txt|gui|gfx)$/i;

function moduleFor(file: string): ModuleId | null {
  if (file.startsWith("common/national_focus/")) return "focus";
  if (file.startsWith("common/technologies/")) return "tech";
  if (file.startsWith("localisation/")) return "loc";
  if (file.startsWith("history/states/")) return "states";
  if (file.startsWith("history/countries/") || file.startsWith("common/countries/") || file.startsWith("common/country_tags/")) return "countries";
  return null;
}

export function ValidatorModule() {
  const { settings, setModule, map, loadMap, mapLoading } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [issues, setIssues] = useState<v.Issue[] | null>(null);
  const [running, setRunning] = useState(false);
  const [ranAt, setRanAt] = useState<Date | null>(null);
  const [only, setOnly] = useState<"all" | v.Level>("all");
  const [runs, setRuns] = useState(0);

  useEffect(() => {
    if (!map && !mapLoading) loadMap();
  }, [map, mapLoading, loadMap]);

  useEffect(() => {
    if (!p.mod || !game) return;
    let live = true;
    const t = setTimeout(async () => {
      setRunning(true);
      try {
        const out = await runChecks();
        if (live) {
          setIssues(out);
          setRanAt(new Date());
        }
      } catch (e) {
        if (live) setIssues([{ level: "error", file: "(validator)", message: String(e) }]);
      } finally {
        if (live) setRunning(false);
      }
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.mod, p.revision, game, map, runs]);

  async function runChecks(): Promise<v.Issue[]> {
    const all = modFilesUnder(p, "");
    const out: v.Issue[] = [];

    out.push(...v.checkDescriptor(all.get("descriptor.mod") ?? null));
    for (const [rel, text] of all) {
      if (isBinary(rel)) continue;
      if (SCRIPT_EXT.test(rel)) out.push(...v.checkSyntax(rel, text));
      if (rel.startsWith("localisation/") && rel.endsWith(".yml")) out.push(...v.checkLocFile(rel, text));
    }

    // Focus trees: references are checked against the mod's trees, then the game's shared focuses.
    const focusFiles = new Map([...modFilesUnder(p, "common/national_focus/")].filter(([r]) => r.endsWith(".txt")));
    let focusIds: string[] = [];
    if (focusFiles.size) {
      let res = v.checkFocusFiles(focusFiles, new Set());
      if (res.issues.some((i) => /does not exist/.test(i.message))) {
        // Load the game's own focus ids only when something points outside the mod.
        const names = await api.gameListFiles(game!, "common/national_focus");
        const other = new Set<string>();
        for (const rel of names) {
          if (focusFiles.has(rel) || !rel.endsWith(".txt")) continue;
          const f = parseFocusFile(await p.effective(rel));
          for (const x of [...f.trees.flatMap((t) => t.focuses), ...f.shared]) other.add(x.id);
        }
        res = v.checkFocusFiles(focusFiles, other);
      }
      out.push(...res.issues);
      focusIds = res.ids;
    }

    // Technologies: against every technology the game would load with the mod.
    const techFiles = new Map([...modFilesUnder(p, "common/technologies/")].filter(([r]) => r.endsWith(".txt")));
    let techIds: string[] = [];
    if (techFiles.size) {
      const other = new Set<string>();
      for (const rel of await api.gameListFiles(game!, "common/technologies")) {
        if (techFiles.has(rel)) continue;
        for (const t of parseTechFile(await p.effective(rel)).techs) other.add(t.id);
      }
      const folders = new Set(parseFolders(await p.effective("common/technology_tags/00_technology.txt")).map((f) => f.name));
      const res = v.checkTechFiles(techFiles, other, folders);
      out.push(...res.issues);
      techIds = res.ids;
    }

    // Names for the mod's own focuses and technologies.
    const modLoc = new Set<string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k] of parseLocLines(t)) modLoc.add(k);
    const wanted = [...focusIds, ...techIds].filter((k) => !modLoc.has(k));
    if (wanted.length) {
      const got = await api.locGet(game!, "english", wanted);
      for (const k of wanted.filter((k) => !(k in got))) {
        const file = focusIds.includes(k) ? [...focusFiles].find(([, t]) => t.includes(k))?.[0] : [...techFiles].find(([, t]) => t.includes(k))?.[0];
        out.push({ level: "warning", file: file ?? "localisation", message: `${k} has no English name, so the game shows the raw id.`, hint: "Give it a name in its editor or in Localisation." });
      }
    }

    // States, against the game's states that the mod does not replace.
    const stateFiles = modFilesUnder(p, "history/states/");
    if (stateFiles.size && map) {
      const mine = new Set(stateFiles.keys());
      const states: v.StateLite[] = map.meta.states.filter((s) => !mine.has(s.file));
      for (const [rel, text] of stateFiles) states.push(...parseStateFile(text, rel, () => undefined));
      const tags = new Set(map.meta.countries.map((c) => c.tag));
      for (const text of modFilesUnder(p, "common/country_tags/").values()) for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9]{2})\s*=/gm)) tags.add(m[1]);
      const sea = new Set(map.meta.provinces.filter((x) => x.kind !== "land").map((x) => x.id));
      out.push(...v.checkStates(states, mine, tags, sea));
    }

    // Pictures and songs the mod points to: in the mod, or in the game's own folders.
    {
      const mine = new Set([...p.saved.keys(), ...[...p.pending].filter(([, x]) => x !== null).map(([k]) => k)].map((k) => k.split("\\").join("/").toLowerCase()));
      const scripts = new Map([...all].filter(([r]) => r.endsWith(".gfx") || /^music\/.*\.asset$/i.test(r)));
      const dirs = new Map<string, Set<string>>();
      const wanted = new Set<string>();
      for (const t of scripts.values()) for (const m of t.matchAll(/(?:texturefile|file)\s*=\s*"([^"]+)"/gi)) wanted.add(m[1].split("\\").join("/"));
      for (const w of wanted) {
        if (mine.has(w.toLowerCase())) continue;
        const dir = w.slice(0, w.lastIndexOf("/"));
        if (!dirs.has(dir)) dirs.set(dir, new Set((await api.gameListFiles(game!, dir).catch(() => [] as string[])).map((x) => x.split("\\").join("/").toLowerCase())));
      }
      out.push(...v.checkAssets(scripts, (rel) => {
        const l = rel.toLowerCase();
        if (mine.has(l)) return true;
        const d = dirs.get(rel.slice(0, rel.lastIndexOf("/")));
        return !!d && (d.has(l) || d.has(l.slice(l.lastIndexOf("/") + 1)));
      }));
    }

    // Equipment, technologies and units must agree with each other.
    {
      const mineEq = parseEquipment(all.get(EQUIPMENT_FILE) ?? "");
      const techs = [...all].filter(([r]) => r.startsWith("common/technologies/") && r.endsWith(".txt")).flatMap(([file, t]) => parseTechFile(t).techs.map((x) => ({ file, id: x.id, equipments: x.equipments })));
      const needs = parseSubUnits(all.get("common/units/kaiserwerk_units.txt") ?? "").map((u) => ({ file: "common/units/kaiserwerk_units.txt", unit: u.id, keys: Object.keys(u.need) }));
      if (mineEq.length || techs.some((t) => t.equipments.length) || needs.some((n) => n.keys.length)) out.push(...v.checkEquipmentLinks(mineEq, techs, needs, await loadGameEquipment(game!)));
    }

    out.push(...checkExtras(all, ["democratic", "communism", "fascism", "neutrality"]));

    const rank = (i: v.Issue) => (i.level === "error" ? 0 : 1);
    return out.sort((a, b) => rank(a) - rank(b) || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0));
  }

  const shown = useMemo(() => (issues ?? []).filter((i) => only === "all" || i.level === only), [issues, only]);
  const byFile = useMemo(() => {
    const m = new Map<string, v.Issue[]>();
    for (const i of shown) m.set(i.file, [...(m.get(i.file) ?? []), i]);
    return m;
  }, [shown]);
  const errors = issues?.filter((i) => i.level === "error").length ?? 0;
  const warnings = issues?.filter((i) => i.level === "warning").length ?? 0;

  if (!p.mod)
    return (
      <div className="empty"><div className="inner">
        <h2>Validator</h2>
        <p>Open or create a mod first. The validator checks your mod's files, not the game's.</p>
        <button className="btn primary" onClick={() => setModule("overview")}>Go to Overview</button>
      </div></div>
    );

  return (
    <div className="page validator">
      <div className="eyebrow">Tools</div>
      <h1>Validator</h1>
      <p className="lead">Checks {p.mod.name} for mistakes that crash the game, make it skip a file, or show raw ids instead of names. It runs again on every change{p.pending.size ? ", including unsaved ones" : ""}.</p>

      <div className="vsummary">
        <div className={`vstat ${errors ? "bad" : "good"}`}>
          {errors ? <CircleX size={18} /> : <CheckCircle2 size={18} />}
          <b>{issues ? errors : "…"}</b> {errors === 1 ? "error" : "errors"}
        </div>
        <div className={`vstat ${warnings ? "warn" : "good"}`}>
          <AlertTriangle size={18} />
          <b>{issues ? warnings : "…"}</b> {warnings === 1 ? "warning" : "warnings"}
        </div>
        <div className="vfilter">
          {(["all", "error", "warning"] as const).map((k) => (
            <button key={k} className={`pill selectable ${only === k ? "on" : ""}`} onClick={() => setOnly(k)}>{k === "all" ? "All" : k === "error" ? "Errors" : "Warnings"}</button>
          ))}
        </div>
        <button className="btn sm" onClick={() => setRuns((n) => n + 1)} disabled={running}>
          <RefreshCw size={13} className={running ? "spin" : ""} /> {running ? "Checking…" : "Check again"}
        </button>
        {ranAt && <span className="muted" style={{ fontSize: 12 }}>Last check {ranAt.toLocaleTimeString()}</span>}
      </div>
      {!map && <p className="muted">Loading the map so states can be checked too…</p>}

      {issues && !issues.length && (
        <div className="card vclean"><CheckCircle2 size={22} /> No problems found. The mod is ready to export.</div>
      )}

      {[...byFile].map(([file, list]) => {
        const mod = moduleFor(file);
        return (
          <div className="card vfile" key={file}>
            <div className="vfilehead">
              <span className="mono">{file}</span>
              {mod && <button className="btn sm ghost" onClick={() => setModule(mod)}>Open editor</button>}
            </div>
            {list.map((i, k) => (
              <div className={`vissue ${i.level}`} key={k}>
                {i.level === "error" ? <CircleX size={15} /> : <AlertTriangle size={15} />}
                <div>
                  <div>{i.line ? <span className="mono vline">line {i.line}</span> : null}{i.message}</div>
                  {i.hint && <div className="muted vhint">{i.hint}</div>}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
