// Edits to countries: names, colour and the start-date history (capital, politics, stats).
import { useCallback, useEffect, useState } from "react";
import { COUNTRY_LOC_FILE, COUNTRY_TAGS_FILE, IDEOLOGIES, popularities, type Ideology } from "../../shared/countryGen";
import { setRaw, setValue } from "../../shared/edit";
import { getBlock, getNum, getStr, parse } from "../../shared/script";
import { setLocKey } from "../../shared/stateEdit";
import type { CountryInfo } from "../../shared/types";
import { api } from "./api";
import { modFilesUnder, useProject } from "./project";
import { useApp } from "./store";

export interface CountryHistory {
  file: string;
  capital: number | null;
  ruling: Ideology | null;
  popularity: Record<string, number>;
  elections: boolean;
  stability: number | null;
  warSupport: number | null;
  researchSlots: number | null;
}

let vanillaHistory: Promise<string[]> | null = null;

export function readHistory(file: string, text: string): CountryHistory {
  const b = parse(text);
  const pol = getBlock(b, "set_politics");
  const pops = getBlock(b, "set_popularities");
  const popularity: Record<string, number> = {};
  for (const i of IDEOLOGIES) popularity[i] = getNum(pops, i) ?? 0;
  const st = getNum(b, "set_stability");
  const ws = getNum(b, "set_war_support");
  return {
    file,
    capital: getNum(b, "capital") ?? null,
    ruling: (getStr(pol, "ruling_party") as Ideology | undefined) ?? null,
    popularity,
    elections: getStr(pol, "elections_allowed") === "yes",
    stability: st === undefined ? null : Math.round(st * 100),
    warSupport: ws === undefined ? null : Math.round(ws * 100),
    researchSlots: getNum(b, "set_research_slots") ?? null,
  };
}

export function useCountryOps() {
  const game = useApp().settings.gamePath;
  const p = useProject();

  const historyFile = useCallback(
    async (tag: string): Promise<string | null> => {
      const own = [...modFilesUnder(p, "history/countries/").keys()].find((r) => r.slice(18).toUpperCase().startsWith(`${tag} `) || r.slice(18).toUpperCase().startsWith(`${tag}-`));
      if (own) return own;
      if (!game) return null;
      vanillaHistory ??= api.gameListFiles(game, "history/countries").catch(() => {
        vanillaHistory = null; // retry next time
        return [] as string[];
      });
      return (await vanillaHistory).find((r) => r.slice(18).toUpperCase().startsWith(`${tag} `) || r.slice(18).toUpperCase().startsWith(`${tag}-`)) ?? null;
    },
    [game, p],
  );

  const editHistory = useCallback(
    async (file: string, label: string, fn: (t: string) => string) => {
      const base = await p.effective(file);
      const next = fn(base);
      if (next !== base) p.apply(label, { [file]: next });
    },
    [p],
  );

  /** Rename: sets the plain and per-ideology names, so the new name shows whatever the government. */
  const rename = useCallback(
    (c: CountryInfo, name: string, adjective?: string) => {
      let loc = p.current(COUNTRY_LOC_FILE) ?? "";
      for (const suffix of ["", ...IDEOLOGIES.map((i) => `_${i}`)]) {
        loc = setLocKey(loc, "english", `${c.tag}${suffix}`, name);
        loc = setLocKey(loc, "english", `${c.tag}${suffix}_DEF`, name);
        if (adjective) loc = setLocKey(loc, "english", `${c.tag}${suffix}_ADJ`, adjective);
      }
      p.apply(`Rename ${c.tag} to ${name}`, { [COUNTRY_LOC_FILE]: loc });
    },
    [p],
  );

  /** Colour: countries the mod added keep it in their own file; the game's own use colors.txt. */
  const setColor = useCallback(
    async (c: CountryInfo, rgb: [number, number, number]) => {
      const ownTag = (p.current(COUNTRY_TAGS_FILE) ?? "").includes(`${c.tag} =`);
      const raw = `rgb { ${rgb.join(" ")} }`;
      if (ownTag && c.file) {
        const t = await p.effective(c.file);
        p.apply(`Colour of ${c.name}`, { [c.file]: setRaw(t, ["color"], `{ ${rgb.join(" ")} }`) });
      } else {
        const rel = "common/countries/colors.txt";
        const t = await p.effective(rel);
        p.apply(`Colour of ${c.name}`, { [rel]: setRaw(t, [c.tag, "color"], raw) });
      }
    },
    [p],
  );

  const setRuling = (file: string, ideology: Ideology, pct: number) =>
    editHistory(file, `Government: ${ideology} ${pct}%`, (t) => {
      t = setValue(t, ["set_politics", "ruling_party"], ideology);
      const pops = popularities(ideology, pct);
      for (const i of IDEOLOGIES) t = setValue(t, ["set_popularities", i], pops[i]);
      return t;
    });

  return { historyFile, editHistory, rename, setColor, setRuling };
}

/** Loads a country's history file and keeps it in step with the project. */
export function useCountryHistory(tag: string | null) {
  const p = useProject();
  const ops = useCountryOps();
  const [h, setH] = useState<CountryHistory | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    setMissing(false);
    setH((cur) => (cur && cur.file.slice(18).toUpperCase().startsWith(tag ?? "#") ? cur : null));
    if (!tag) return;
    (async () => {
      const f = await ops.historyFile(tag);
      if (!live) return;
      if (!f) return setMissing(true);
      const t = await p.effective(f);
      if (live) setH(readHistory(f, t));
    })().catch(() => live && setMissing(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tag, p.revision, p.mod]);
  return { history: h && tag ? h : null, missing, ops };
}
