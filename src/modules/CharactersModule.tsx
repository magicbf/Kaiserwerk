// Characters & leaders: pick a country, see its people with their portraits, make new leaders, generals,
// admirals and advisors with forms. The mod's characters live in one generated file per country.
import { Copy, ImageIcon, Plus, Trash2, UserRoundPlus, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ADVISOR_SLOTS, characterId, charFile, parseCharacters, parseIdeologies, parseTraitNames, removeCharacter, upsertCharacter,
  type Character,
} from "../../shared/characters";
import { locToText, parseLocLines, removeLocKey } from "../../shared/loc";
import { setLocKey } from "../../shared/stateEdit";
import { IconPicker, PORTRAIT, type PickResult } from "../components/IconPicker";
import { PortraitStudio } from "../components/PortraitStudio";
import type { PortraitSpec } from "../lib/portrait";
import { api } from "../lib/api";
import { modFilesUnder, useProject } from "../lib/project";
import { useSprites } from "../lib/sprites";
import { useApp } from "../lib/store";
import { useWorld } from "../lib/world";
import { FocusList } from "./FocusModule";

const LOC_FILE = "localisation/english/replace/kaiserwerk_characters_l_english.yml";
const PORTRAIT_GFX = ["interface/_leader_portraits.gfx", "interface/kaiserwerk_portraits.gfx"];

const blank = (id: string): Character => ({ id, gender: "male", portrait: "", portraitSmall: "" });

function Skill({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <label className="skill">
      {label}
      <input type="number" className="input" min={1} max={9} value={value} onChange={(e) => onChange(Math.max(1, Math.min(9, Number(e.target.value) || 1)))} />
    </label>
  );
}

export function CharactersModule() {
  const { settings, loadMap, map } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const world = useWorld();
  useEffect(() => {
    if (!map) loadMap();
  }, [map, loadMap]);
  const [tag, setTag] = useState("");
  const [find, setFind] = useState("");
  const [gameChars, setGameChars] = useState<Character[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Character | null>(null);
  const [draftName, setDraftName] = useState("");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [isNew, setIsNew] = useState(false);
  const [picking, setPicking] = useState(false);
  const [studio, setStudio] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [ideologies, setIdeologies] = useState<Map<string, string[]>>(new Map());
  const [leaderTraits, setLeaderTraits] = useState<string[]>([]);
  const [unitTraits, setUnitTraits] = useState<string[]>([]);
  const editable = !!p.mod;

  // game data used by the pickers
  useEffect(() => {
    if (!game) return;
    (async () => {
      setIdeologies(parseIdeologies(await api.gameReadFile(game, "common/ideologies/00_ideologies.txt").catch(() => "")));
      const read = async (dir: string) => {
        const out = new Set<string>();
        for (const f of await api.gameListFiles(game, dir).catch(() => [] as string[]))
          if (/\.txt$/i.test(f)) for (const n of parseTraitNames(await api.gameReadFile(game, `${dir}/${f}`).catch(() => ""))) out.add(n);
        return [...out].sort();
      };
      setLeaderTraits(await read("common/country_leader"));
      setUnitTraits(await read("common/unit_leader"));
    })();
  }, [game]);

  useEffect(() => {
    if (!game || !tag) return setGameChars([]);
    api.gameReadFile(game, `common/characters/${tag}.txt`).then((t) => setGameChars(parseCharacters(t)), () => setGameChars([]));
  }, [game, tag]);

  const file = tag ? charFile(tag) : "";
  const modChars = useMemo(() => (tag ? parseCharacters(p.current(file) ?? "") : []), [tag, p.revision, p.mod]); // eslint-disable-line react-hooks/exhaustive-deps
  const modLoc = useMemo(() => {
    const m = new Map<string, string>();
    for (const [rel, t] of modFilesUnder(p, "localisation/")) if (/_l_english\.yml$/i.test(rel)) for (const [k, v] of parseLocLines(t)) m.set(k, v);
    return m;
  }, [p.mod, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!game || !gameChars.length) return;
    (async () => {
      const got = await api.locGet(game, "english", gameChars.map((c) => c.id));
      const refs = [...new Set(Object.values(got).flatMap((v) => [...v.matchAll(/\$([A-Za-z0-9_.]+)\$/g)].map((m) => m[1])))];
      const more = refs.length ? await api.locGet(game, "english", refs) : {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(got)) out[k] = v.replace(/\$([A-Za-z0-9_.]+)\$/g, (m, r) => more[r] ?? m);
      setNames(out);
    })().catch(() => {});
  }, [game, gameChars]);
  const nameOf = (id: string) => locToText(modLoc.get(id) ?? names[id] ?? id.replace(/^[A-Z0-9]{3}_/, "").replace(/_/g, " "));

  const portraitNames = [...gameChars, ...modChars, ...(draft ? [draft] : [])].map((c) => c.portrait).filter(Boolean);
  const pics = useSprites(portraitNames, PORTRAIT_GFX);

  const countries = useMemo(() => {
    const q = find.trim().toLowerCase();
    return (world?.countries ?? []).filter((c) => !q || c.tag.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).slice(0, 60);
  }, [world, find]);

  const open = (c: Character, fresh: boolean) => {
    setDraft(structuredClone(c));
    setDraftName(nameOf(c.id));
    setExtra({});
    setIsNew(fresh);
    setSel(c.id);
  };
  const startNew = () => {
    const id = characterId(tag, "new person", new Set([...gameChars, ...modChars].map((c) => c.id)));
    open({ ...blank(id), leader: undefined }, true);
    setDraftName("");
  };
  const copyOf = (c: Character) => {
    const nm = nameOf(c.id);
    const id = characterId(tag, nm, new Set([...gameChars, ...modChars].map((x) => x.id)));
    open({ ...structuredClone(c), id }, true);
    setDraftName(nm);
  };

  const save = () => {
    if (!draft || !editable || !tag) return;
    const nm = draftName.trim() || draft.id;
    let c = draft;
    if (isNew) {
      c = { ...draft, id: characterId(tag, nm, new Set([...gameChars, ...modChars].map((x) => x.id))) };
    }
    const files: Record<string, string> = {
      ...extra,
      [file]: upsertCharacter(p.current(file) ?? "", c, tag),
      [LOC_FILE]: setLocKey(p.current(LOC_FILE) ?? "", "english", c.id, nm),
    };
    p.apply(`${isNew ? "Add" : "Change"} character ${nm}`, files);
    setDraft(c);
    setIsNew(false);
    setSel(c.id);
    setExtra({});
  };
  const remove = (id: string) => {
    p.apply(`Remove character ${id}`, { [file]: removeCharacter(p.current(file) ?? "", id, tag), [LOC_FILE]: removeLocKey(p.current(LOC_FILE) ?? "", id) });
    if (sel === id) {
      setSel(null);
      setDraft(null);
    }
  };

  const onPick = (r: PickResult) => {
    setPicking(false);
    setStudio(false);
    if (!draft) return;
    setDraft({ ...draft, portrait: r.name, portraitSmall: Object.keys(r.files).length ? r.name + PORTRAIT.small!.suffix : draft.portraitSmall });
    setExtra((e) => ({ ...e, ...r.files }));
  };

  // A portrait made in the studio keeps its settings next to the picture, so it can be opened again.
  const savedSpec = useMemo(() => {
    if (!draft?.portrait) return undefined;
    const rel = `gfx/leaders/KW/${draft.portrait.replace(/^GFX_/, "")}.kwportrait.json`;
    const t = extra[rel] ?? p.current(rel);
    try { return t ? (JSON.parse(t) as PortraitSpec) : undefined; } catch { return undefined; }
  }, [draft?.portrait, extra, p.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const studioSpec = savedSpec;
  const studioName = savedSpec && draft?.portrait ? draft.portrait.replace(/^GFX_portrait_kw_/, "") : draftName;

  const set = (patch: Partial<Character>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const ideoOptions = [...ideologies.entries()];
  const modIds = new Set(modChars.map((c) => c.id));

  const roles = (c: Character) => [c.leader && "Leader", c.army && (c.army.kind === "field_marshal" ? "Field marshal" : "General"), c.navy && "Admiral", c.advisor && "Advisor"].filter(Boolean).join(" · ") || "No role";

  const Card = ({ c, mine }: { c: Character; mine: boolean }) => (
    <button className={`charcard ${sel === c.id ? "on" : ""}`} onClick={() => (mine ? open(c, false) : (setSel(c.id), setDraft(null)))}>
      <span className="charpic">{pics.get(c.portrait) ? <img src={pics.get(c.portrait)} alt="" /> : <UserRoundPlus size={22} />}</span>
      <span className="charname">{nameOf(c.id)}</span>
      <span className="muted charrole">{roles(c)}</span>
      {mine && <span className="pill">yours</span>}
    </button>
  );

  const shownGame = gameChars.find((c) => c.id === sel && !modIds.has(c.id));

  return (
    <div className="page wide">
      <div className="eyebrow">Content</div>
      <h2>Characters &amp; leaders</h2>
      {!editable && <p className="lead">Open or create a mod first (Overview) to make characters. You can still browse the game's.</p>}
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
                <button className="btn primary sm" disabled={!editable} onClick={startNew}><Plus size={13} /> New character</button>
              </div>
              {!!modChars.length && <div className="eyebrow">In your mod</div>}
              <div className="chargrid">{modChars.map((c) => <Card key={c.id} c={c} mine />)}</div>
              <div className="eyebrow">In the game ({gameChars.filter((c) => !modIds.has(c.id)).length})</div>
              <div className="chargrid">{gameChars.filter((c) => !modIds.has(c.id)).map((c) => <Card key={c.id} c={c} mine={false} />)}</div>
              {!gameChars.length && <p className="muted">The game has no characters for this country.</p>}
            </>
          )}
        </div>

        <div className="card chared">
          {shownGame && (
            <>
              <h3>{nameOf(shownGame.id)}</h3>
              <p className="muted">{roles(shownGame)}. This one belongs to the game and is read only.</p>
              {shownGame.leader && <p>Leader: {shownGame.leader.ideology}. Traits: {shownGame.leader.traits.join(", ") || "none"}</p>}
              {shownGame.army && <p>Skill {shownGame.army.skill} (attack {shownGame.army.attack}, defense {shownGame.army.defense}, planning {shownGame.army.planning}, logistics {shownGame.army.logistics})</p>}
              <button className="btn" disabled={!editable} onClick={() => copyOf(shownGame)}><Copy size={13} /> Make my own copy to change</button>
            </>
          )}
          {!draft && !shownGame && <p className="muted">Pick a character, or make a new one.</p>}
          {draft && (
            <>
              <div className="row between">
                <h3>{isNew ? "New character" : "Editing"}</h3>
                {!isNew && <button className="btn sm ghost" onClick={() => remove(draft.id)}><Trash2 size={13} /> Delete</button>}
              </div>
              <div className="charhead">
                <span className="charpic big">{pics.get(draft.portrait) ? <img src={pics.get(draft.portrait)} alt="" /> : <UserRoundPlus size={36} />}</span>
                <div>
                  <div className="field"><label>Name</label><div className="val"><input className="input" value={draftName} placeholder="First Last" onChange={(e) => setDraftName(e.target.value)} /></div></div>
                  <div className="field"><label>Gender</label><div className="val">
                    <select className="input" value={draft.gender} onChange={(e) => set({ gender: e.target.value as Character["gender"] })}>
                      <option value="male">Male</option><option value="female">Female</option><option value="undefined">Not specified</option>
                    </select>
                  </div></div>
                  <button className="btn sm" onClick={() => setPicking(true)}><ImageIcon size={13} /> {draft.portrait ? "Change portrait" : "Choose a portrait"}</button>
                  <button className="btn sm" style={{ marginLeft: 6 }} onClick={() => setStudio(true)}><Wand2 size={13} /> {savedSpec ? "Edit this portrait" : "Portrait studio"}</button>
                  {draft.portrait && <div className="muted mono" style={{ fontSize: 11 }}>{draft.portrait}</div>}
                </div>
              </div>

              <label className="check"><input type="checkbox" checked={!!draft.leader} onChange={(e) => set({ leader: e.target.checked ? { ideology: ideoOptions[0]?.[1][0] ?? "neutrality", traits: [], expire: "1965.1.1.1" } : undefined })} /> Country leader</label>
              {draft.leader && (
                <div className="role">
                  <div className="field"><label>Ideology</label><div className="val">
                    <select className="input" value={draft.leader.ideology} onChange={(e) => set({ leader: { ...draft.leader!, ideology: e.target.value } })}>
                      {ideoOptions.map(([g, types]) => <optgroup key={g} label={g}>{types.map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>)}
                      {!ideoOptions.length && <option value={draft.leader.ideology}>{draft.leader.ideology}</option>}
                    </select>
                  </div></div>
                  <FocusList label="Leader traits" ids={draft.leader.traits} all={leaderTraits} readOnly={false} onChange={(ids) => set({ leader: { ...draft.leader!, traits: ids } })} />
                </div>
              )}

              <label className="check"><input type="checkbox" checked={!!draft.army} onChange={(e) => set({ army: e.target.checked ? { kind: "corps_commander", skill: 1, attack: 1, defense: 1, planning: 1, logistics: 1, traits: [] } : undefined })} /> Army commander</label>
              {draft.army && (
                <div className="role">
                  <div className="field"><label>Rank</label><div className="val">
                    <select className="input" value={draft.army.kind} onChange={(e) => set({ army: { ...draft.army!, kind: e.target.value as "corps_commander" | "field_marshal" } })}>
                      <option value="corps_commander">General</option><option value="field_marshal">Field marshal</option>
                    </select>
                  </div></div>
                  <div className="skills">
                    <Skill label="Skill" value={draft.army.skill} onChange={(n) => set({ army: { ...draft.army!, skill: n } })} />
                    <Skill label="Attack" value={draft.army.attack} onChange={(n) => set({ army: { ...draft.army!, attack: n } })} />
                    <Skill label="Defense" value={draft.army.defense} onChange={(n) => set({ army: { ...draft.army!, defense: n } })} />
                    <Skill label="Planning" value={draft.army.planning} onChange={(n) => set({ army: { ...draft.army!, planning: n } })} />
                    <Skill label="Logistics" value={draft.army.logistics} onChange={(n) => set({ army: { ...draft.army!, logistics: n } })} />
                  </div>
                  <FocusList label="Army traits" ids={draft.army.traits} all={unitTraits} readOnly={false} onChange={(ids) => set({ army: { ...draft.army!, traits: ids } })} />
                </div>
              )}

              <label className="check"><input type="checkbox" checked={!!draft.navy} onChange={(e) => set({ navy: e.target.checked ? { skill: 1, attack: 1, defense: 1, maneuvering: 1, coordination: 1, traits: [] } : undefined })} /> Admiral</label>
              {draft.navy && (
                <div className="role">
                  <div className="skills">
                    <Skill label="Skill" value={draft.navy.skill} onChange={(n) => set({ navy: { ...draft.navy!, skill: n } })} />
                    <Skill label="Attack" value={draft.navy.attack} onChange={(n) => set({ navy: { ...draft.navy!, attack: n } })} />
                    <Skill label="Defense" value={draft.navy.defense} onChange={(n) => set({ navy: { ...draft.navy!, defense: n } })} />
                    <Skill label="Manoeuvre" value={draft.navy.maneuvering} onChange={(n) => set({ navy: { ...draft.navy!, maneuvering: n } })} />
                    <Skill label="Coordination" value={draft.navy.coordination} onChange={(n) => set({ navy: { ...draft.navy!, coordination: n } })} />
                  </div>
                  <FocusList label="Navy traits" ids={draft.navy.traits} all={unitTraits} readOnly={false} onChange={(ids) => set({ navy: { ...draft.navy!, traits: ids } })} />
                </div>
              )}

              <label className="check"><input type="checkbox" checked={!!draft.advisor} onChange={(e) => set({ advisor: e.target.checked ? { slot: "political_advisor", cost: 150, traits: [] } : undefined })} /> Advisor</label>
              {draft.advisor && (
                <div className="role">
                  <div className="field"><label>Slot</label><div className="val">
                    <select className="input" value={draft.advisor.slot} onChange={(e) => set({ advisor: { ...draft.advisor!, slot: e.target.value } })}>
                      {ADVISOR_SLOTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </div></div>
                  <div className="field"><label>Political power cost</label><div className="val">
                    <input type="number" className="input" style={{ width: 90 }} value={draft.advisor.cost} onChange={(e) => set({ advisor: { ...draft.advisor!, cost: Number(e.target.value) || 0 } })} />
                  </div></div>
                  <FocusList label="Advisor traits" ids={draft.advisor.traits} all={leaderTraits} readOnly={false} onChange={(ids) => set({ advisor: { ...draft.advisor!, traits: ids } })} />
                </div>
              )}

              <button className="btn primary" style={{ marginTop: 14 }} disabled={!editable || !draftName.trim()} onClick={save}>
                {isNew ? "Add to my mod" : "Save changes"}
              </button>
            </>
          )}
        </div>
      </div>
      {studio && <PortraitStudio name={studioName} initial={studioSpec} onPick={onPick} onClose={() => setStudio(false)} />}
      {picking && <IconPicker kind={PORTRAIT} current={draft?.portrait ?? ""} suggestName={draftName || "person"} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  );
}
