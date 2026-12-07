// One API for the UI. In the desktop app it calls the Rust core through Tauri commands;
// in a plain browser (npm run dev) it calls the dev bridge served by Vite.
import type { DetectResult, GameInfo, MapMeta } from "../../shared/types";
import type { LocSearch } from "../../shared/loc";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

async function bridge(path: string, params: Record<string, string | string[]> = {}): Promise<Response> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) q.append(k, x);
  const res = await fetch(`/__kw/${path}?${q}`);
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      msg = (await res.json()).error ?? msg;
    } catch {
      /* not json */
    }
    throw new Error(msg);
  }
  return res;
}

export interface ModFile {
  path: string;
  content: string;
  /** content is base64 (images such as flags) */
  base64?: boolean;
}

async function post<T>(path: string, game: string, body: unknown): Promise<T> {
  const res = await fetch(`/__kw/${path}?${new URLSearchParams({ game })}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error ?? String(res.status));
  return j as T;
}

export const api = {
  async detectInstalls(remembered: string[]): Promise<DetectResult> {
    if (inTauri) return tauriInvoke("detect_installs", { remembered });
    return (await bridge("detect", { remembered })).json();
  },
  async validateGameDir(game: string): Promise<boolean> {
    if (inTauri) return tauriInvoke("validate_game_dir", { game });
    return (await (await bridge("validate", { game })).json()).ok;
  },
  async gameInfo(game: string): Promise<GameInfo> {
    if (inTauri) return tauriInvoke("game_info", { game });
    return (await bridge("game-info", { game })).json();
  },
  async mapMeta(game: string): Promise<MapMeta> {
    if (inTauri) return tauriInvoke("map_meta", { game });
    return (await bridge("map-meta", { game })).json();
  },
  /** Province id per pixel (u16, rows top to bottom). */
  async mapIds(game: string): Promise<Uint16Array> {
    const buf = inTauri ? await tauriInvoke<ArrayBuffer>("map_ids", { game }) : await (await bridge("map-ids", { game })).arrayBuffer();
    return new Uint16Array(buf);
  },
  async modCreate(game: string, name: string, tags: string[]): Promise<{ path: string; descriptor: string }> {
    if (inTauri) return tauriInvoke("mod_create", { game, name, tags });
    return post("mod-create", game, { name, tags });
  },
  async modReadFiles(game: string, modPath: string, prefix = ""): Promise<ModFile[]> {
    if (inTauri) return tauriInvoke("mod_read_files", { game, modPath, prefix });
    return post("mod-read-files", game, { modPath, prefix });
  },
  /** Another mod of the playset, read only: text files with their text, others by name. */
  async modReadOther(game: string, modPath: string): Promise<ModFile[]> {
    if (inTauri) return tauriInvoke("mod_read_other", { modPath });
    return post("mod-read-other", game, { modPath });
  },
  /** Writes only inside the Documents mod folder; the core refuses anything else. */
  async modWriteFiles(game: string, modPath: string, files: ModFile[], deletes: string[] = []): Promise<number> {
    if (inTauri) return tauriInvoke("mod_write_files", { game, modPath, files, deletes });
    return post("mod-write-files", game, { modPath, files, deletes });
  },
  /** Shared copies of the mod (zip, Workshop files) go to <mod root>/Kaiserwerk exports; returns that folder. */
  async exportFiles(game: string, files: ModFile[]): Promise<string> {
    if (inTauri) return tauriInvoke("export_files", { game, files });
    return post("export-files", game, { files });
  },
  async gameReadFile(game: string, rel: string): Promise<string> {
    if (inTauri) return tauriInvoke("game_read_file", { game, rel });
    return post("game-read-file", game, { rel });
  },
  /** A game file as bytes (images), read only. */
  async gameReadBinary(game: string, rel: string): Promise<Uint8Array> {
    const b64: string = inTauri ? await tauriInvoke("game_read_binary", { game, rel }) : await post("game-read-binary", game, { rel });
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },
  async gameListFiles(game: string, relDir: string): Promise<string[]> {
    if (inTauri) return tauriInvoke("game_list_files", { game, relDir });
    return post("game-list-files", game, { relDir });
  },
  async locLanguages(game: string): Promise<string[]> {
    if (inTauri) return tauriInvoke("loc_languages", { game });
    return (await bridge("loc-languages", { game })).json();
  },
  async locGet(game: string, lang: string, keys: string[]): Promise<Record<string, string>> {
    if (inTauri) return tauriInvoke("loc_get", { game, lang, keys });
    return post("loc-get", game, { lang, keys });
  },
  async locSearch(game: string, lang: string, query: string, limit = 200): Promise<LocSearch> {
    if (inTauri) return tauriInvoke("loc_search", { game, lang, query, limit });
    return post("loc-search", game, { lang, query, limit });
  },
  /** Ask the user for a folder. Returns null if cancelled or unsupported. */
  async pickFolder(title: string): Promise<string | null> {
    if (inTauri) {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const r = await open({ directory: true, title });
      return typeof r === "string" ? r : null;
    }
    return window.prompt(`${title}\n(Paste the folder path)`);
  },
};
