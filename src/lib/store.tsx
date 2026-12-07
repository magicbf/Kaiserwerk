import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { GameInfo, GameInstall, MapMeta } from "../../shared/types";
import { api } from "./api";

export type ModuleId =
  | "overview"
  | "game"
  | "mod-export"
  | "snapshots"
  | "wiz-country"
  | "wiz-tech"
  | "wiz-focus"
  | "map"
  | "states"
  | "regions"
  | "painter"
  | "diplomacy"
  | "startdates"
  | "countries"
  | "characters"
  | "extras"
  | "focus"
  | "tech"
  | "ideas"
  | "events"
  | "ideologies"
  | "scripted"
  | "rules"
  | "decisions"
  | "units"
  | "equipment"
  | "doctrines"
  | "mio"
  | "models"
  | "gui"
  | "windows"
  | "radio"
  | "loc"
  | "validator"
  | "conflicts"
  | "script"
  | "settings";

interface Settings {
  gamePath: string | null;
  manualPaths: string[];
  navCollapsed: boolean;
  lastMod: { name: string; path: string } | null;
}

const KEY = "kaiserwerk.settings.v1";
const loadSettings = (): Settings => {
  try {
    return { gamePath: null, manualPaths: [], navCollapsed: false, lastMod: null, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { gamePath: null, manualPaths: [], navCollapsed: false, lastMod: null };
  }
};

export interface MapData {
  meta: MapMeta;
  ids: Uint16Array;
}

interface Ctx {
  settings: Settings;
  setSettings: (p: Partial<Settings>) => void;
  module: ModuleId;
  setModule: (m: ModuleId) => void;
  installs: GameInstall[];
  detectLog: string[];
  detecting: boolean;
  redetect: () => Promise<void>;
  game: GameInfo | null;
  gameError: string | null;
  map: MapData | null;
  mapLoading: boolean;
  mapError: string | null;
  loadMap: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [module, setModule] = useState<ModuleId>("map");
  const [installs, setInstalls] = useState<GameInstall[]>([]);
  const [detectLog, setDetectLog] = useState<string[]>([]);
  const [detecting, setDetecting] = useState(true);
  const [game, setGame] = useState<GameInfo | null>(null);
  const [gameError, setGameError] = useState<string | null>(null);
  const [map, setMap] = useState<MapData | null>(null);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const setSettings = useCallback((p: Partial<Settings>) => {
    setSettingsState((s) => {
      const n = { ...s, ...p };
      localStorage.setItem(KEY, JSON.stringify(n));
      return n;
    });
  }, []);

  const redetect = useCallback(async () => {
    setDetecting(true);
    try {
      const r = await api.detectInstalls(settings.manualPaths);
      setInstalls(r.installs);
      setDetectLog(r.log);
      if (r.installs.length && !r.installs.some((i) => i.path === settings.gamePath)) setSettings({ gamePath: r.installs[0].path });
    } catch (e) {
      setDetectLog([String(e)]);
    } finally {
      setDetecting(false);
    }
  }, [settings.manualPaths, settings.gamePath, setSettings]);

  useEffect(() => {
    void redetect();
    // only on start and when manual paths change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.manualPaths]);

  useEffect(() => {
    setGame(null);
    setMap(null);
    setGameError(null);
    if (!settings.gamePath) return;
    api.gameInfo(settings.gamePath).then(setGame, (e) => setGameError(String(e)));
  }, [settings.gamePath]);

  const loadMap = useCallback(() => {
    if (!settings.gamePath || mapLoading || map) return;
    setMapLoading(true);
    setMapError(null);
    const g = settings.gamePath;
    Promise.all([api.mapMeta(g), api.mapIds(g)])
      .then(([meta, ids]) => setMap({ meta, ids }))
      .catch((e) => setMapError(String(e)))
      .finally(() => setMapLoading(false));
  }, [settings.gamePath, mapLoading, map]);

  // The core reads the install folder; the detector knows where it came from (Steam, GOG…).
  const gameWithSource = useMemo(() => {
    if (!game) return null;
    const det = installs.find((i) => i.path.toLowerCase() === game.install.path.toLowerCase());
    return det ? { ...game, install: { ...game.install, source: det.source } } : game;
  }, [game, installs]);

  const value = useMemo(
    () => ({ settings, setSettings, module, setModule, installs, detectLog, detecting, redetect, game: gameWithSource, gameError, map, mapLoading, mapError, loadMap }),
    [settings, setSettings, module, installs, detectLog, detecting, redetect, gameWithSource, gameError, map, mapLoading, mapError, loadMap],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
