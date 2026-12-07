// Mod folder access for the browser dev bridge. Mirrors src-tauri/src/modfs.rs, including the
// write guard: files can only land inside Documents\...\Hearts of Iron IV\mod, never in a game install.
import fs from "node:fs";
import path from "node:path";
import { hoi4UserDir, readInstall } from "./detect.ts";

export interface ModFile {
  path: string;
  content: string;
  /** content is base64 (images such as flags) */
  base64?: boolean;
}

// KW_MOD_ROOT lets the dev bridge run against a scratch folder for testing.
export const modRoot = () => process.env.KW_MOD_ROOT ?? path.join(hoi4UserDir(), "mod");

const norm = (p: string) => path.resolve(p).replace(/\//g, "\\").toLowerCase().replace(/\\+$/, "");
const inside = (child: string, parent: string) => {
  const c = norm(child);
  const p = norm(parent);
  return c === p || c.startsWith(p + "\\");
};

export function checkedWritePath(target: string, game: string): string {
  if (inside(target, game)) throw new Error(`Refusing to write inside the game install: ${target}`);
  if (!inside(target, modRoot())) throw new Error(`Refusing to write outside the mod folder: ${target}`);
  return path.resolve(target);
}

function modDir(modPath: string, game: string): string {
  const p = checkedWritePath(modPath, game);
  if (norm(p) === norm(modRoot())) throw new Error("Pick a mod folder, not the mod root");
  return p;
}

function relOk(rel: string) {
  if (!rel || rel.includes("..") || rel.includes(":") || /^[\\/]/.test(rel)) throw new Error(`Invalid mod file path: ${rel}`);
}

export function sanitizeFolder(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_")
    .replace(/^_+|_+$/g, "");
  return s || "my_mod";
}

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

export function descriptorText(name: string, version: string, supported: string, tags: string[], modPath?: string): string {
  let t = `version="${q(version)}"\n`;
  if (tags.length) t += `tags={\n${tags.map((x) => `\t"${q(x)}"\n`).join("")}}\n`;
  t += `name="${q(name)}"\nsupported_version="${q(supported)}"\n`;
  if (modPath) t += `path="${q(modPath)}"\n`;
  return t;
}

function atomicWrite(target: string, content: string | Buffer) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = target.replace(/\.[^.\\/]*$/, "") + ".kwtmp";
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, target);
}

export function createMod(game: string, name: string, tags: string[]) {
  const folder = sanitizeFolder(name);
  const dir = path.join(modRoot(), folder);
  const outer = path.join(modRoot(), `${folder}.mod`);
  if (fs.existsSync(dir) || fs.existsSync(outer)) throw new Error(`A mod folder named "${folder}" already exists`);
  const raw = readInstall(game, "manual").rawVersion ?? "1.20.1";
  const supported = [...raw.split(".").slice(0, 2), "*"].join(".");
  atomicWrite(checkedWritePath(path.join(dir, "descriptor.mod"), game), descriptorText(name, "0.1.0", supported, tags));
  atomicWrite(checkedWritePath(outer, game), descriptorText(name, "0.1.0", supported, tags, dir.replace(/\\/g, "/")));
  return { path: dir, descriptor: outer };
}

const TEXT_EXT = new Set([".txt", ".yml", ".mod", ".csv", ".gui", ".gfx", ".asset", ".json", ".sfx", ".lua"]);
const BIN_EXT = new Set([".tga", ".dds", ".png", ".ogg", ".mesh", ".bmp", ".wav"]);

/** Another mod of the playset, read only: text with its text, everything else by name. */
export function readOtherMod(modPath: string): ModFile[] {
  if (!fs.existsSync(path.join(modPath, "descriptor.mod"))) throw new Error("That folder is not a mod");
  const out: ModFile[] = [];
  const stack = [modPath];
  const TEXT = new Set([".txt", ".yml", ".csv", ".gui", ".gfx", ".asset", ".sfx", ".lua"]);
  while (stack.length) {
    const d = stack.pop()!;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else out.push({ path: path.relative(modPath, p).replace(/\\/g, "/"), content: TEXT.has(path.extname(e.name).toLowerCase()) ? fs.readFileSync(p, "utf8") : "" });
    }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function readFiles(game: string, modPath: string, prefix: string): ModFile[] {
  const dir = modDir(modPath, game);
  if (prefix) relOk(prefix);
  const out: ModFile[] = [];
  const stack = [prefix ? path.join(dir, prefix) : dir];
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
      else if (TEXT_EXT.has(path.extname(e.name).toLowerCase()))
        out.push({ path: path.relative(dir, p).replace(/\\/g, "/"), content: fs.readFileSync(p, "utf8") });
      else if (BIN_EXT.has(path.extname(e.name).toLowerCase()))
        out.push({ path: path.relative(dir, p).replace(/\\/g, "/"), content: fs.readFileSync(p).toString("base64"), base64: true });
    }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function writeFiles(game: string, modPath: string, files: ModFile[], deletes: string[]): number {
  const dir = modDir(modPath, game);
  const targets = files.map((f) => {
    relOk(f.path);
    return [checkedWritePath(path.join(dir, f.path), game), f.base64 ? Buffer.from(f.content, "base64") : f.content] as const;
  });
  const dels = deletes.map((d) => {
    relOk(d);
    return checkedWritePath(path.join(dir, d), game);
  });
  for (const [t, c] of targets) atomicWrite(t, c);
  for (const d of dels) if (fs.existsSync(d)) fs.unlinkSync(d);
  if (files.some((f) => f.path === "descriptor.mod")) {
    // The launcher reads <mod root>/<folder>.mod: the descriptor plus a path line.
    const inner = fs.readFileSync(path.join(dir, "descriptor.mod"), "utf8");
    const lines = inner.split(/\r?\n/).filter((l) => l && !/^\s*path/.test(l));
    const text = `${lines.join("\n")}\npath="${q(dir.split(path.sep).join("/"))}"\n`;
    atomicWrite(checkedWritePath(path.join(modRoot(), `${path.basename(dir)}.mod`), game), text);
  }
  return targets.length;
}

/** Shared copies of a mod go to <mod root>/Kaiserwerk exports/, never into a mod folder or the game. */
export function writeExports(game: string, files: ModFile[]): string {
  const base = path.join(modRoot(), "Kaiserwerk exports");
  const targets = files.map((f) => {
    relOk(f.path);
    return [checkedWritePath(path.join(base, f.path), game), f.base64 ? Buffer.from(f.content, "base64") : f.content] as const;
  });
  for (const [t, c] of targets) atomicWrite(t, c);
  return base;
}

export function readGameFile(game: string, rel: string): string {
  relOk(rel);
  return fs.readFileSync(path.join(game, rel), "utf8");
}

/** A game file as base64 (images, sounds), read only. */
export function readGameBinary(game: string, rel: string): string {
  relOk(rel);
  return fs.readFileSync(path.join(game, rel)).toString("base64");
}

export function listGameFiles(game: string, relDir: string): string[] {
  relOk(relDir);
  return fs
    .readdirSync(path.join(game, relDir), { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => `${relDir.replace(/\/$/, "")}/${e.name}`)
    .sort();
}
