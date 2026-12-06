// The game's military industrial organisations, read once.
import { parseMios, type Mio } from "../../shared/mio";
import { api } from "./api";

export interface GameMios { orgs: Mio[]; names: Record<string, string> }
let cache: Promise<GameMios> | null = null;

export function loadGameMios(game: string): Promise<GameMios> {
  cache ??= (async () => {
    const files = (await api.gameListFiles(game, "common/military_industrial_organization/organizations")).map((f) => f.split("\\").join("/")).filter((f) => /\.txt$/i.test(f) && !/_template_/.test(f));
    const orgs: Mio[] = [];
    for (const f of files) orgs.push(...parseMios(await api.gameReadFile(game, f).catch(() => "")).filter((m) => !m.id.startsWith("DEBUG_")));
    const names = await api.locGet(game, "english", orgs.map((o) => o.id)).catch(() => ({} as Record<string, string>));
    return { orgs, names };
  })().catch((e) => { cache = null; throw e; });
  return cache;
}
