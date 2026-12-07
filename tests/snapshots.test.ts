import { describe, expect, it } from "vitest";
import { diffFiles, lineDiff, makeSnapshot, parseSnapshot, restoreChanges } from "../shared/snapshots.ts";

describe("snapshots", () => {
  const cur = new Map([["a.txt", "1\n2\n3"], ["b.txt", "x"], ["kaiserwerk/snapshots/old.json", "{}"], ["big.bmp", "z".repeat(3_000_001)]]);
  it("keeps files, leaves out snapshots and big files", () => {
    const s = makeSnapshot("s1", "first", "2026-01-01", cur);
    expect(Object.keys(s.files).sort()).toEqual(["a.txt", "b.txt"]);
    expect(s.skipped).toEqual(["big.bmp"]);
    expect(parseSnapshot(JSON.stringify(s))).toEqual(s);
    expect(parseSnapshot("nope")).toBeNull();
  });
  it("diffs lines and files", () => {
    expect(lineDiff("a\nb\nc", "a\nB\nc").map((l) => l.t + l.s)).toEqual([" a", "-b", "+B", " c"]);
    const d = diffFiles({ "a.txt": "1\n2", "gone.txt": "q" }, { "a.txt": "1\n3", "new.txt": "n" });
    expect(d.map((x) => `${x.kind}:${x.rel}`)).toEqual(["changed:a.txt", "removed:gone.txt", "added:new.txt"]);
    expect(d[0]).toMatchObject({ added: 1, removed: 1 });
  });
  it("restores: puts files back, removes new ones, keeps snapshots and big files", () => {
    const s = makeSnapshot("s1", "first", "t", cur);
    const now = new Map([["a.txt", "changed"], ["c.txt", "new"], ["kaiserwerk/snapshots/s1.json", "{}"], ["big.bmp", "z".repeat(3_000_001)]]);
    expect(restoreChanges(s, now)).toEqual({ "a.txt": "1\n2\n3", "b.txt": "x", "c.txt": null });
  });
});
