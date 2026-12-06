// Game localisation index for the dev bridge (read only). Mirrors src-tauri/src/loc.rs.
import fs from "node:fs";
import path from "node:path";
import { parseLocLines, type LocEntry } from "../shared/loc.ts";

export function languages(game: string): string[] {
  return fs
    .readdirSync(path.join(game, "localisation"), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

export function loadLoc(game: string, lang: string): LocEntry[] {
  if (!/^[A-Za-z0-9_]+$/.test(lang)) throw new Error(`Invalid language: ${lang}`);
  const out: LocEntry[] = [];
  const stack = [path.join(game, "localisation", lang)];
  while (stack.length) {
    const d = stack.pop()!;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.name.endsWith(".yml")) {
        const rel = path.relative(game, p).replace(/\\/g, "/");
        for (const [key, value] of parseLocLines(fs.readFileSync(p, "utf8"))) out.push({ key, value, file: rel });
      }
    }
  }
  return out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
