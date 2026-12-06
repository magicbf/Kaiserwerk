// Data contract between the UI and the core (Rust in the app, Node dev bridge in the browser).
// Keep in sync with src-tauri/src/model.rs.

export type InstallSource = "steam" | "gog" | "msstore" | "paradox" | "manual" | "env";

export interface GameInstall {
  path: string;
  source: InstallSource;
  /** e.g. "1.20.1.0" from launcher-settings.json, null if missing */
  rawVersion: string | null;
  /** e.g. "Operation Postern v1.20.1.0.0fd1 (724a)" */
  versionName: string | null;
  /** distPlatform from launcher-settings.json */
  platform: string | null;
}

export interface DlcInfo {
  folder: string;
  name: string;
  steamId: string | null;
  category: string | null;
  affectsChecksum: boolean;
}

export interface ModInfo {
  name: string;
  /** descriptor file relative to the documents folder, e.g. "mod/ugc_123.mod" */
  descriptor: string | null;
  path: string | null;
  remoteFileId: string | null;
  supportedVersion: string | null;
  enabled: boolean;
  position: number | null;
}

export interface Playset {
  name: string;
  /** "launcher" = launcher-v2.sqlite, "dlc_load" = dlc_load.json fallback */
  source: "launcher" | "dlc_load";
  mods: ModInfo[];
}

export interface GameInfo {
  install: GameInstall;
  documentsDir: string;
  modDir: string;
  dlcs: DlcInfo[];
  integratedDlcs: string[];
  disabledDlcs: string[];
  localMods: ModInfo[];
  playset: Playset | null;
  counts: { provinces: number; states: number; focusTrees: number; commonFolders: number };
}

export interface DetectResult {
  installs: GameInstall[];
  /** where each detector looked, for the "Game & DLCs" screen */
  log: string[];
}

export type ProvinceKind = "land" | "sea" | "lake";

export interface Province {
  id: number;
  rgb: [number, number, number];
  kind: ProvinceKind;
  coastal: boolean;
  terrain: string;
  continent: number;
  /** state id, 0 if none (sea provinces) */
  state: number;
}

export interface StateInfo {
  id: number;
  name: string;
  locKey: string;
  file: string;
  owner: string | null;
  controller: string | null;
  cores: string[];
  claims: string[];
  manpower: number;
  category: string | null;
  provinces: number[];
  victoryPoints: [number, number][];
  buildings: Record<string, number>;
  provinceBuildings: Record<string, Record<string, number>>;
  resources: Record<string, number>;
  impassable: boolean;
}

export interface CountryInfo {
  tag: string;
  name: string;
  color: [number, number, number];
  file: string | null;
}

export interface MapMeta {
  width: number;
  height: number;
  provinces: Province[];
  states: StateInfo[];
  countries: CountryInfo[];
  strategicRegions: { id: number; name: string; provinces: number[] }[];
  terrains: string[];
  continents: string[];
  /** ms spent building, for the status bar */
  buildMs: number;
}
