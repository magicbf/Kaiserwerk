// The game's doctrine tracks, grand doctrines and subdoctrines, read once.
import { FOLDERS, GRAND_DIR, parseGrand, parseSubs, type Grand, type Sub } from "../../shared/doctrines";
import { parseSpans } from "../../shared/edit";
import { api } from "./api";

export interface Track { id: string; folder: string; name: string }
export interface GameDoctrines { tracks: Track[]; grands: Grand[]; subs: Sub[]; loc: Record<string, string> }

let cache: Promise<GameDoctrines> | null = null;
const norm = (s: string) => s.split("\\").join("/");

export function loadGameDoctrines(game: string): Promise<GameDoctrines> {
  cache ??= (async () => {
    const tracks: Track[] = [];
    for (const f of FOLDERS) {
      const t = await api.gameReadFile(game, `common/doctrines/tracks/${f.tracksFile}`).catch(() => "");
      for (const e of parseSpans(t).entries) {
        if (!e.key || e.value.kind !== "block") continue;
        const nm = e.value.entries.find((x) => x.key === "name");
        tracks.push({ id: e.key, folder: f.id, name: nm?.value.kind === "scalar" ? nm.value.text : e.key });
      }
    }
    const grands: Grand[] = [], subs: Sub[] = [];
    for (const rel of (await api.gameListFiles(game, "common/doctrines/grand_doctrines")).map(norm)) if (rel.startsWith(GRAND_DIR) && /\.txt$/i.test(rel)) grands.push(...parseGrand(await api.gameReadFile(game, rel).catch(() => "")));
    for (const f of FOLDERS) for (const rel of (await api.gameListFiles(game, `common/doctrines/subdoctrines/${f.sub}`).catch(() => [] as string[])).map(norm)) if (/.txt$/i.test(rel)) subs.push(...parseSubs(await api.gameReadFile(game, rel).catch(() => "")));
    const keys = [...tracks.map((t) => t.name), ...grands.flatMap((g) => [g.name, g.desc]), ...subs.flatMap((s) => [s.name, s.desc])].filter(Boolean);
    const loc = await api.locGet(game, "english", [...new Set(keys)]).catch(() => ({} as Record<string, string>));
    return { tracks, grands, subs, loc };
  })().catch((e) => { cache = null; throw e; });
  return cache;
}
