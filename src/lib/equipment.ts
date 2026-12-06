// The game's equipment definitions, read once.
import { parseEquipment, type EqEntry } from "../../shared/equipment";
import { api } from "./api";

let cache: Promise<EqEntry[]> | null = null;

export function loadGameEquipment(game: string): Promise<EqEntry[]> {
  cache ??= (async () => {
    const files = (await api.gameListFiles(game, "common/units/equipment")).map((f) => f.split("\\").join("/")).filter((f) => /^common\/units\/equipment\/[^/]+\.txt$/i.test(f));
    const out: EqEntry[] = [];
    for (const f of files) out.push(...parseEquipment(await api.gameReadFile(game, f).catch(() => "")));
    return out;
  })().catch((e) => { cache = null; throw e; });
  return cache;
}
