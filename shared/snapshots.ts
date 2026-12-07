// Snapshots: a named copy of the whole mod to go back to, and a comparison of any two states of it.
export const SNAP_DIR = "kaiserwerk/snapshots/";
export const snapFile = (id: string) => `${SNAP_DIR}${id}.json`;
/** files above this size (for example map images) are left out of snapshots */
export const MAX_FILE = 3_000_000;

export interface Snapshot {
  id: string;
  name: string;
  /** ISO time */
  at: string;
  files: Record<string, string>;
  /** files left out because they were large */
  skipped: string[];
}

export function makeSnapshot(id: string, name: string, at: string, files: Map<string, string>): Snapshot {
  const out: Record<string, string> = {};
  const skipped: string[] = [];
  for (const [rel, t] of files) {
    if (rel.startsWith(SNAP_DIR)) continue;
    if (t.length > MAX_FILE) skipped.push(rel);
    else out[rel] = t;
  }
  return { id, name, at, files: out, skipped };
}
export function parseSnapshot(src: string): Snapshot | null {
  try {
    const j = JSON.parse(src) as Snapshot;
    return j && typeof j.id === "string" && j.files ? { ...j, skipped: j.skipped ?? [] } : null;
  } catch {
    return null;
  }
}

export interface FileChange { rel: string; kind: "added" | "removed" | "changed"; added: number; removed: number }
/** What differs between two sets of files, `a` being the earlier. */
export function diffFiles(a: Record<string, string>, b: Record<string, string>): FileChange[] {
  const out: FileChange[] = [];
  for (const rel of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (rel.startsWith(SNAP_DIR)) continue;
    const x = a[rel], y = b[rel];
    if (x === y) continue;
    if (x === undefined) out.push({ rel, kind: "added", added: lines(y).length, removed: 0 });
    else if (y === undefined) out.push({ rel, kind: "removed", added: 0, removed: lines(x).length });
    else {
      const d = lineDiff(x, y);
      out.push({ rel, kind: "changed", added: d.filter((l) => l.t === "+").length, removed: d.filter((l) => l.t === "-").length });
    }
  }
  return out.sort((p, q) => p.rel.localeCompare(q.rel));
}
const lines = (t: string) => (t === "" ? [] : t.split(/\r?\n/));

export interface DiffLine { t: " " | "+" | "-"; s: string }
/** Line diff by longest common subsequence, trimmed of the shared start and end so it stays quick. */
export function lineDiff(a: string, b: string): DiffLine[] {
  const x = lines(a), y = lines(b);
  let s = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0;
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const mx = x.slice(s, x.length - e), my = y.slice(s, y.length - e);
  const out: DiffLine[] = x.slice(0, s).map((l) => ({ t: " ", s: l }));
  if (mx.length * my.length > 4_000_000) {
    out.push(...mx.map((l) => ({ t: "-" as const, s: l })), ...my.map((l) => ({ t: "+" as const, s: l })));
  } else {
    const n = mx.length, m = my.length;
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = mx[i] === my[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (mx[i] === my[j]) { out.push({ t: " ", s: mx[i] }); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: "-", s: mx[i++] });
      else out.push({ t: "+", s: my[j++] });
    }
    while (i < n) out.push({ t: "-", s: mx[i++] });
    while (j < m) out.push({ t: "+", s: my[j++] });
  }
  out.push(...x.slice(x.length - e).map((l) => ({ t: " " as const, s: l })));
  return out;
}

/** The changes that put the mod back to the snapshot (null removes a file). Snapshots themselves are kept. */
export function restoreChanges(snap: Snapshot, current: Map<string, string>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [rel, t] of Object.entries(snap.files)) if (current.get(rel) !== t) out[rel] = t;
  for (const rel of current.keys()) if (!rel.startsWith(SNAP_DIR) && !(rel in snap.files) && !snap.skipped.includes(rel)) out[rel] = null;
  return out;
}
