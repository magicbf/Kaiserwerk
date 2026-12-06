import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readMesh, writeMesh } from "../shared/pdxmesh.ts";

const GAME = process.env.KW_GAME ?? "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
function walk(d: string, out: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    const f = join(d, n);
    if (statSync(f).isDirectory()) walk(f, out);
    else if (n.endsWith(".mesh")) out.push(f);
  }
  return out;
}

describe("pdxmesh", () => {
  it.skipIf(!existsSync(GAME))("round-trips the game's own meshes byte for byte", () => {
    const files = walk(join(GAME, "gfx/models"));
    let n = 0;
    const bad: string[] = [];
    for (const f of files) {
      const b = new Uint8Array(readFileSync(f));
      if (String.fromCharCode(...b.subarray(0, 4)) !== "@@b@") continue;
      n++;
      const w = writeMesh(readMesh(b));
      if (w.length !== b.length || w.some((v, i) => v !== b[i])) bad.push(f);
    }
    expect(n).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  });
});
