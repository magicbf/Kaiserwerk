// Localisation editor: search the game's text and your mod's, change any line, add new keys.
import { Plus, RotateCcw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { locToText, parseLocLines, removeLocKey, searchLoc, type LocEntry } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import { api } from "../lib/api";
import { modFilesUnder, useProject } from "../lib/project";
import { useApp } from "../lib/store";

const LIMIT = 150;
const ownFile = (lang: string) => `localisation/${lang}/replace/kaiserwerk_l_${lang}.yml`;

function LocRow({ e, game, mine, onSave, onReset, readOnly }: { e: { key: string }; game?: LocEntry; mine?: LocEntry; onSave: (text: string) => void; onReset?: () => void; readOnly: boolean }) {
  const shown = locToText(mine?.value ?? game?.value ?? "");
  const [v, setV] = useState(shown);
  useEffect(() => setV(shown), [shown]);
  const long = shown.length > 70 || shown.includes("\n");
  const commit = () => v !== shown && onSave(v);
  return (
    <tr className={mine ? "mine" : ""}>
      <td className="mono key" title={mine?.file ?? game?.file}>{e.key}</td>
      <td>
        {long ? (
          <textarea className="input" readOnly={readOnly} rows={Math.min(6, Math.ceil(v.length / 70) + v.split("\n").length - 1)} value={v} onChange={(x) => setV(x.target.value)} onBlur={commit} />
        ) : (
          <input className="input" readOnly={readOnly} value={v} onChange={(x) => setV(x.target.value)} onBlur={commit} onKeyDown={(x) => x.key === "Enter" && (x.target as HTMLInputElement).blur()} />
        )}
        {mine && game && <div className="muted orig" title="The game's own text">Game: {locToText(game.value)}</div>}
      </td>
      <td className="act">
        {mine && onReset && (
          <button className="btn sm ghost" title={game ? "Back to the game's text" : "Remove this key"} onClick={onReset}>
            <RotateCcw size={13} />
          </button>
        )}
      </td>
    </tr>
  );
}

export function LocalisationModule() {
  const { settings, setModule } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [langs, setLangs] = useState<string[]>(["english"]);
  const [lang, setLang] = useState("english");
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [res, setRes] = useState<{ total: number; entries: LocEntry[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newText, setNewText] = useState("");

  useEffect(() => {
    if (game) api.locLanguages(game).then(setLangs).catch(() => {});
  }, [game]);
  useEffect(() => {
    const t = setTimeout(() => setQ(query), 250);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => {
    if (!game || onlyMine) return;
    let live = true;
    setErr(null);
    api
      .locSearch(game, lang, q, LIMIT)
      .then((r) => live && setRes(r))
      .catch((e) => live && setErr(String(e)));
    return () => {
      live = false;
    };
  }, [game, lang, q, onlyMine]);

  // The mod's own lines for this language, newest edits included.
  const mine = useMemo(() => {
    const out = new Map<string, LocEntry>();
    if (!p.mod) return out;
    for (const [rel, text] of modFilesUnder(p, "localisation/")) {
      if (!rel.toLowerCase().endsWith(`_l_${lang}.yml`)) continue;
      for (const [key, value] of parseLocLines(text)) out.set(key, { key, value, file: rel });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.mod, p.revision, lang]);

  const rows = useMemo(() => {
    const own = searchLoc([...mine.values()], q, LIMIT).entries;
    const keys = new Set(own.map((e) => e.key));
    const gameRows = onlyMine ? [] : (res?.entries ?? []).filter((e) => !keys.has(e.key));
    const gameByKey = new Map((res?.entries ?? []).map((e) => [e.key, e]));
    return [...own.map((e) => ({ key: e.key, mine: e, game: gameByKey.get(e.key) })), ...gameRows.map((e) => ({ key: e.key, mine: undefined, game: e }))];
  }, [mine, res, q, onlyMine]);

  const save = (key: string, text: string) => {
    const where = mine.get(key)?.file ?? ownFile(lang);
    p.apply(`Text of ${key}`, { [where]: setLocKey(p.current(where) ?? "", lang, key, text) });
  };
  const reset = (key: string) => {
    const where = mine.get(key)?.file;
    if (where) p.apply(`Reset ${key}`, { [where]: removeLocKey(p.current(where) ?? "", key) });
  };

  return (
    <div className="page locpage">
      <div className="eyebrow">Content</div>
      <h2>Localisation</h2>
      <p className="lead">
        Every piece of text in the game, by key. Change a line and it goes into your mod, overriding the game's text. Your changes are highlighted and can be reset.
      </p>
      {!p.mod && (
        <div className="card" style={{ marginBottom: 12 }}>
          Browsing only. <button className="linkbtn" onClick={() => setModule("overview")}>Open or create a mod</button> to change text.
        </div>
      )}
      <div className="locbar">
        <div className="searchbox static">
          <Search size={14} />
          <input placeholder="Search keys or text, e.g. GER_fascism or Reich" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className="input" style={{ width: 150 }} value={lang} onChange={(e) => setLang(e.target.value)}>
          {langs.map((l) => <option key={l} value={l}>{l.replace(/_/g, " ")}</option>)}
        </select>
        <label className="check" style={{ marginTop: 0 }}>
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only my mod's text ({mine.size})
        </label>
        <span className="muted" style={{ marginLeft: "auto", fontSize: 12 }}>
          {onlyMine ? `${rows.length} lines` : res ? `${res.total.toLocaleString()} matches${res.total > LIMIT ? `, showing ${LIMIT}` : ""}` : "Indexing…"}
        </span>
      </div>
      {err && <div className="bad">{err}</div>}
      {p.mod && (
        <div className="locnew">
          <input className="input mono" style={{ width: 260 }} placeholder="NEW_KEY" value={newKey} onChange={(e) => setNewKey(e.target.value.replace(/[^A-Za-z0-9_.-]/g, ""))} />
          <input className="input" placeholder="Text" value={newText} onChange={(e) => setNewText(e.target.value)} />
          <button
            className="btn sm"
            disabled={!newKey || !newText}
            onClick={() => {
              save(newKey, newText);
              setQuery(newKey);
              setNewKey("");
              setNewText("");
            }}
          >
            <Plus size={13} /> Add key
          </button>
        </div>
      )}
      <table className="loctable">
        <tbody>
          {rows.map((r) => (
            <LocRow key={r.key} e={r} game={r.game} mine={r.mine} readOnly={!p.mod} onSave={(t) => save(r.key, t)} onReset={() => reset(r.key)} />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && res && <div className="muted">Nothing matches.</div>}
    </div>
  );
}
