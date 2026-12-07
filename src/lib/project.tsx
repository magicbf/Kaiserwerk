// The open mod. Edits are kept as whole-file texts per game-relative path ("history/states/1-France.txt").
// Nothing touches disk until the user saves, and saving only ever writes inside the mod folder.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import { useApp } from "./store";

export interface OpenMod {
  name: string;
  path: string;
}

interface Change {
  rel: string;
  /** content in the mod before the edit; null = file not in the mod (vanilla applies) */
  before: string | null;
  after: string | null;
}

interface Edit {
  label: string;
  changes: Change[];
}

interface ProjectCtx {
  mod: OpenMod | null;
  loading: boolean;
  error: string | null;
  /** files on disk in the mod */
  saved: Map<string, string>;
  /** unsaved edits; null = delete from mod */
  pending: Map<string, string | null>;
  dirty: boolean;
  /** bumps on every change, for memo dependencies */
  revision: number;
  open: (m: OpenMod) => Promise<void>;
  create: (name: string, tags: string[]) => Promise<void>;
  close: () => void;
  /** current mod text of a file, or null if the mod doesn't have it */
  current: (rel: string) => string | null;
  /** effective text: the mod's version, else the game's (read only) */
  effective: (rel: string) => Promise<string>;
  /** apply an edit: map of rel -> new text (null removes the file from the mod) */
  apply: (label: string, files: Record<string, string | null>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: string | null;
  canRedo: string | null;
  save: () => Promise<number>;
  saving: boolean;
  lastSaved: Date | null;
}

const Ctx = createContext<ProjectCtx | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { settings, setSettings } = useApp();
  const game = settings.gamePath;
  const [mod, setMod] = useState<OpenMod | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Map<string, string>>(new Map());
  const [pending, setPending] = useState<Map<string, string | null>>(new Map());
  // Undo/redo stacks live in refs (no side effects inside state updaters); `revision` re-renders.
  const undoRef = useRef<Edit[]>([]);
  const redoRef = useRef<Edit[]>([]);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const vanilla = useRef(new Map<string, string>());

  // Refs so callbacks always see the latest maps.
  const pendingRef = useRef(pending);
  const savedRef = useRef(saved);
  pendingRef.current = pending;
  savedRef.current = saved;

  const current = useCallback((rel: string): string | null => {
    const p = pendingRef.current;
    if (p.has(rel)) return p.get(rel) ?? null;
    return savedRef.current.get(rel) ?? null;
  }, []);

  const effective = useCallback(
    async (rel: string) => {
      const c = current(rel);
      if (c !== null) return c;
      if (!game) throw new Error("No game selected");
      let v = vanilla.current.get(rel);
      if (v === undefined) {
        v = await api.gameReadFile(game, rel);
        vanilla.current.set(rel, v);
      }
      return v;
    },
    [current, game],
  );

  const open = useCallback(
    async (m: OpenMod) => {
      if (!game) return;
      setLoading(true);
      setError(null);
      try {
        const files = await api.modReadFiles(game, m.path);
        setSaved(new Map(files.map((f) => [f.path, f.content])));
        setPending(new Map());
        pendingRef.current = new Map();
        undoRef.current = [];
        redoRef.current = [];
        setMod(m);
        setRevision((r) => r + 1);
        setSettings({ lastMod: m });
      } catch (e) {
        setError(String(e));
      } finally {
        setLoading(false);
      }
    },
    [game, setSettings],
  );

  const create = useCallback(
    async (name: string, tags: string[]) => {
      if (!game) return;
      const r = await api.modCreate(game, name, tags);
      await open({ name, path: r.path });
    },
    [game, open],
  );

  const close = useCallback(() => {
    setMod(null);
    setSaved(new Map());
    setPending(new Map());
    pendingRef.current = new Map();
    undoRef.current = [];
    redoRef.current = [];
    setRevision((r) => r + 1);
    setSettings({ lastMod: null });
  }, [setSettings]);

  // Reopen the last mod on start.
  useEffect(() => {
    if (game && settings.lastMod && !mod) void open(settings.lastMod);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const commit = useCallback((changes: Change[], dir: "after" | "before") => {
    const n = new Map(pendingRef.current);
    for (const c of changes) {
      const v = c[dir];
      const onDisk = savedRef.current.get(c.rel) ?? null;
      if (v === onDisk) n.delete(c.rel);
      else n.set(c.rel, v);
    }
    pendingRef.current = n;
    setPending(n);
    setRevision((r) => r + 1);
  }, []);

  const apply = useCallback(
    (label: string, files: Record<string, string | null>) => {
      const changes: Change[] = Object.entries(files)
        .map(([rel, after]) => ({ rel, before: current(rel), after }))
        .filter((c) => c.before !== c.after);
      if (!changes.length) return;
      commit(changes, "after");
      undoRef.current = [...undoRef.current.slice(-199), { label, changes }];
      redoRef.current = [];
    },
    [current, commit],
  );

  const undo = useCallback(() => {
    const e = undoRef.current.pop();
    if (!e) return;
    redoRef.current.push(e);
    commit(e.changes, "before");
  }, [commit]);

  const redo = useCallback(() => {
    const e = redoRef.current.pop();
    if (!e) return;
    undoRef.current.push(e);
    commit(e.changes, "after");
  }, [commit]);

  const save = useCallback(async () => {
    if (!game || !mod) return 0;
    const p = pendingRef.current;
    if (!p.size) return 0;
    setSaving(true);
    try {
      const files = [...p].filter(([, v]) => v !== null).map(([path, content]) => ({ path, content: content as string, base64: isBinary(path) }));
      const deletes = [...p].filter(([, v]) => v === null).map(([path]) => path);
      const n = await api.modWriteFiles(game, mod.path, files, deletes);
      setSaved((s) => {
        const ns = new Map(s);
        for (const f of files) ns.set(f.path, f.content);
        for (const d of deletes) ns.delete(d);
        savedRef.current = ns;
        return ns;
      });
      setPending(new Map());
      pendingRef.current = new Map();
      setLastSaved(new Date());
      setRevision((r) => r + 1);
      return n + deletes.length;
    } finally {
      setSaving(false);
    }
  }, [game, mod]);

  // Keyboard: Ctrl+S save, Ctrl+Z undo, Ctrl+Y / Ctrl+Shift+Z redo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA") && e.key.toLowerCase() !== "s") return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        void save();
      } else if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, undo, redo]);

  const value = useMemo<ProjectCtx>(
    () => ({
      mod,
      loading,
      error,
      saved,
      pending,
      dirty: pending.size > 0,
      revision,
      open,
      create,
      close,
      current,
      effective,
      apply,
      undo,
      redo,
      canUndo: undoRef.current[undoRef.current.length - 1]?.label ?? null,
      canRedo: redoRef.current[redoRef.current.length - 1]?.label ?? null,
      save,
      saving,
      lastSaved,
    }),
    [mod, loading, error, saved, pending, revision, open, create, close, current, effective, apply, undo, redo, save, saving, lastSaved],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProject(): ProjectCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useProject outside ProjectProvider");
  return c;
}

/** All mod files under a folder, with pending edits applied (null entries removed). */
/** Image files are held as base64 text inside the project. */
export const isBinary = (rel: string) => /\.(tga|dds|png|ogg|mesh|bmp|wav)$/i.test(rel);

export function modFilesUnder(p: Pick<ProjectCtx, "saved" | "pending">, prefix: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of p.saved) if (k.startsWith(prefix)) out.set(k, v);
  for (const [k, v] of p.pending) {
    if (!k.startsWith(prefix)) continue;
    if (v === null) out.delete(k);
    else out.set(k, v);
  }
  return out;
}
