// Game install detection for the browser dev bridge. Mirrors src-tauri/src/locator.rs.
// Everything here only reads: the registry, launcher files and folders.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DetectResult, GameInstall, InstallSource } from "../shared/types.ts";

const APP_ID = "394360";
const FOLDER = "Hearts of Iron IV";

function regQuery(key: string, value?: string): string | null {
  try {
    const args = ["query", key];
    if (value) args.push("/v", value);
    else args.push("/s");
    return execFileSync("reg", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  } catch {
    return null;
  }
}

function regValue(key: string, value: string): string | null {
  const out = regQuery(key, value);
  if (!out) return null;
  const m = new RegExp(`${value}\\s+REG_\\w+\\s+(.*)`, "i").exec(out);
  return m ? m[1].trim() : null;
}

export function isGameDir(dir: string): boolean {
  try {
    return fs.existsSync(path.join(dir, "hoi4.exe")) && fs.existsSync(path.join(dir, "map", "definition.csv"));
  } catch {
    return false;
  }
}

export function readInstall(dir: string, source: InstallSource): GameInstall {
  let rawVersion: string | null = null;
  let versionName: string | null = null;
  let platform: string | null = null;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dir, "launcher-settings.json"), "utf8").replace(/^﻿/, ""));
    rawVersion = j.rawVersion ?? null;
    versionName = j.version ?? null;
    platform = j.distPlatform ?? null;
  } catch {
    /* older or unusual installs have no launcher-settings.json */
  }
  return { path: path.resolve(dir), source, rawVersion, versionName, platform };
}

/** Parse Steam's libraryfolders.vdf for every library path. */
export function steamLibraries(steamRoot: string): string[] {
  const libs = new Set<string>([steamRoot]);
  for (const rel of ["steamapps/libraryfolders.vdf", "config/libraryfolders.vdf"]) {
    try {
      const txt = fs.readFileSync(path.join(steamRoot, rel), "utf8");
      for (const m of txt.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(m[1].replace(/\\\\/g, "\\"));
    } catch {
      /* file missing */
    }
  }
  return [...libs];
}

function steamInstallDir(lib: string): string {
  // The app manifest names the real folder in case it differs from the default.
  try {
    const acf = fs.readFileSync(path.join(lib, "steamapps", `appmanifest_${APP_ID}.acf`), "utf8");
    const m = /"installdir"\s+"([^"]+)"/.exec(acf);
    if (m) return path.join(lib, "steamapps", "common", m[1]);
  } catch {
    /* no manifest in this library */
  }
  return path.join(lib, "steamapps", "common", FOLDER);
}

export function detectInstalls(remembered: string[] = []): DetectResult {
  const log: string[] = [];
  const found = new Map<string, GameInstall>();
  const add = (dir: string, source: InstallSource) => {
    const key = path.resolve(dir).toLowerCase();
    if (found.has(key)) return;
    if (isGameDir(dir)) {
      found.set(key, readInstall(dir, source));
      log.push(`found ${source}: ${dir}`);
    }
  };

  if (process.env.KW_GAME_DIR) add(process.env.KW_GAME_DIR, "env");

  // Steam: registry, then every library on any drive.
  const steamRoots = [
    regValue("HKCU\\Software\\Valve\\Steam", "SteamPath"),
    regValue("HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam", "InstallPath"),
    regValue("HKLM\\SOFTWARE\\Valve\\Steam", "InstallPath"),
  ].filter((x): x is string => !!x);
  for (const root of new Set(steamRoots.map((r) => path.resolve(r)))) {
    log.push(`steam root: ${root}`);
    for (const lib of steamLibraries(root)) {
      log.push(`steam library: ${lib}`);
      add(steamInstallDir(lib), "steam");
    }
  }

  // GOG Galaxy writes one key per game with a "path" value.
  const gog = regQuery("HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games") ?? "";
  for (const block of gog.split(/\r?\n\r?\n/)) {
    if (/gameName\s+REG_SZ\s+Hearts of Iron IV/i.test(block)) {
      const m = /\bpath\s+REG_SZ\s+(.*)/i.exec(block);
      if (m) add(m[1].trim(), "gog");
    }
  }
  log.push("checked GOG Galaxy registry");

  // Microsoft Store / Game Pass: the Xbox app's games folder on each drive.
  const drives = "CDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((d) => `${d}:\\`).filter((d) => fs.existsSync(d));
  for (const d of drives) {
    for (const base of ["XboxGames", "Program Files\\ModifiableWindowsApps"]) {
      const dir = path.join(d, base);
      try {
        for (const name of fs.readdirSync(dir)) {
          if (/hearts of iron iv/i.test(name)) {
            add(path.join(dir, name, "Content"), "msstore");
            add(path.join(dir, name), "msstore");
          }
        }
      } catch {
        /* folder absent */
      }
    }
  }
  log.push(`checked Xbox app folders on ${drives.join(" ")}`);

  // Paradox standalone (launcher-installed) copies.
  const pf = [process.env["ProgramFiles"], process.env["ProgramFiles(x86)"], path.join(os.homedir(), "AppData", "Local", "Programs")];
  for (const p of pf.filter(Boolean) as string[]) add(path.join(p, "Paradox Interactive", FOLDER), "paradox");
  log.push("checked Paradox standalone folders");

  for (const r of remembered) add(r, "manual");

  return { installs: [...found.values()], log };
}

export function documentsDir(): string {
  const raw = regValue("HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "Personal");
  if (raw) {
    const expanded = raw.replace(/%([^%]+)%/g, (_, v) => process.env[v] ?? `%${v}%`);
    if (fs.existsSync(expanded)) return expanded;
  }
  return path.join(os.homedir(), "Documents");
}

export function hoi4UserDir(): string {
  return path.join(documentsDir(), "Paradox Interactive", FOLDER);
}
