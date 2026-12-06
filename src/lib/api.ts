// One API for the UI. In the desktop app it calls the Rust core through Tauri commands;
// in a plain browser (npm run dev) it calls the dev bridge served by Vite.
import type { DetectResult, GameInfo, MapMeta } from "../../shared/types";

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
