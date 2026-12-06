// Reads version, DLCs and playset. Read-only. Mirrors src-tauri/src/gameinfo.rs.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getStr, parse } from "../shared/script.ts";
import type { DlcInfo, GameInfo, ModInfo, Playset } from "../shared/types.ts";
import { hoi4UserDir, readInstall } from "./detect.ts";

const safeDir = (p: string) => {
  try {
    return fs.readdirSync(p, { withFileTypes: true });
  } catch {
    return [];
  }
};

export function readDlcs(game: string): DlcInfo[] {
  const out: DlcInfo[] = [];
  for (const d of safeDir(path.join(game, "dlc"))) {
    if (!d.isDirectory()) continue;
    const dir = path.join(game, "dlc", d.name);
    const desc = safeDir(dir).find((f) => f.isFile() && f.name.endsWith(".dlc"));
    if (!desc) continue;
    const b = parse(fs.readFileSync(path.join(dir, desc.name), "utf8"));
    out.push({
      folder: d.name,
      name: getStr(b, "name") ?? d.name,
      steamId: getStr(b, "steam_id") ?? null,
      category: getStr(b, "category") ?? null,
      affectsChecksum: getStr(b, "affects_checksum") === "yes",
    });
  }
  return out.sort((a, b) => a.folder.localeCompare(b.folder));
}

export function readModDescriptor(file: string, userDir: string): ModInfo | null {
  try {
    const b = parse(fs.readFileSync(file, "utf8"));
    return {
      name: getStr(b, "name") ?? path.basename(file),
      descriptor: path.relative(userDir, file).replace(/\\/g, "/"),
      path: getStr(b, "path") ?? getStr(b, "archive") ?? null,
      remoteFileId: getStr(b, "remote_file_id") ?? null,
      supportedVersion: getStr(b, "supported_version") ?? null,
      enabled: false,
      position: null,
    };
  } catch {
    return null;
  }
}

function readPlayset(userDir: string, localMods: ModInfo[]): Playset | null {
  const db = path.join(userDir, "launcher-v2.sqlite");
  if (fs.existsSync(db)) {
    try {
      const conn = new DatabaseSync(db, { readOnly: true });
      const ps = conn.prepare("select id, name from playsets where isActive = 1 and isRemoved = 0 limit 1").get() as
        | { id: string; name: string }
        | undefined;
      if (ps) {
        const rows = conn
          .prepare(
            `select m.displayName as name, m.dirPath as dir, m.steamId as steamId, m.requiredVersion as rv,
                    pm.enabled as enabled, pm.position as position
             from playsets_mods pm join mods m on m.id = pm.modId
             where pm.playsetId = ? order by pm.position`,
          )
          .all(ps.id) as { name: string; dir: string; steamId: string | null; rv: string | null; enabled: number; position: number }[];
        conn.close();
        return {
          name: ps.name,
          source: "launcher",
          mods: rows.map((r) => ({
            name: r.name,
            descriptor: null,
            path: r.dir,
            remoteFileId: r.steamId,
            supportedVersion: r.rv,
            enabled: !!r.enabled,
            position: r.position,
          })),
        };
      }
      conn.close();
    } catch {
      /* format changed: fall back to dlc_load.json */
    }
  }
  try {
    const j = JSON.parse(fs.readFileSync(path.join(userDir, "dlc_load.json"), "utf8"));
    const enabled: string[] = j.enabled_mods ?? [];
    return {
      name: "Last launch",
      source: "dlc_load",
      mods: enabled.map((d, i) => {
        const m = localMods.find((x) => x.descriptor === d);
        return { ...(m ?? { name: d, descriptor: d, path: null, remoteFileId: null, supportedVersion: null }), enabled: true, position: i };
      }),
    };
  } catch {
    return null;
  }
}

export function readGameInfo(game: string): GameInfo {
  const install = readInstall(game, "manual");
  const userDir = hoi4UserDir();
  const modDir = path.join(userDir, "mod");
  const localMods = safeDir(modDir)
    .filter((f) => f.isFile() && f.name.endsWith(".mod"))
    .map((f) => readModDescriptor(path.join(modDir, f.name), userDir))
    .filter((m): m is ModInfo => !!m);

  let disabledDlcs: string[] = [];
  try {
    disabledDlcs = JSON.parse(fs.readFileSync(path.join(userDir, "dlc_load.json"), "utf8")).disabled_dlcs ?? [];
  } catch {
    /* none */
  }

  const definition = fs.readFileSync(path.join(game, "map", "definition.csv"), "utf8");
  const provinces = definition.split(/\r?\n/).filter((l) => /^\d+;/.test(l) && !l.startsWith("0;")).length;

  return {
    install,
    documentsDir: userDir,
    modDir,
    dlcs: readDlcs(game),
    integratedDlcs: safeDir(path.join(game, "integrated_dlc")).filter((d) => d.isDirectory()).map((d) => d.name),
    disabledDlcs,
    localMods,
    playset: readPlayset(userDir, localMods),
    counts: {
      provinces,
      states: safeDir(path.join(game, "history", "states")).filter((f) => f.name.endsWith(".txt")).length,
      focusTrees: safeDir(path.join(game, "common", "national_focus")).filter((f) => f.name.endsWith(".txt")).length,
      commonFolders: safeDir(path.join(game, "common")).filter((d) => d.isDirectory()).length,
    },
  };
}

