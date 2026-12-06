// Paradox script (Clausewitz/Jomini) reader.
// This is the read-only tree parser used by the dev bridge and the UI. The Rust core has
// the same grammar (src-tauri/src/script.rs). A lossless writer comes with the editors.

export type Scalar = string;
export interface Tagged {
  tag: string;
  block: Block;
}
export type Value = Scalar | Block | Tagged;
export interface Entry {
  /** null for bare list items like the numbers in `provinces = { 1 2 3 }` */
  key: string | null;
  op: string;
  value: Value;
}
export interface Block {
  entries: Entry[];
}

type Tok = { t: "word" | "str" | "op" | "open" | "close"; v: string };

const OPS = ["==", "<=", ">=", "!=", "?=", "=", "<", ">"];

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const n = src.length;
  if (src.charCodeAt(0) === 0xfeff) i = 1;
  while (i < n) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\r" || c === "\n" || c === " ") {
      i++;
      continue;
    }
    if (c === "#") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "{") {
      out.push({ t: "open", v: c });
      i++;
      continue;
    }
    if (c === "}") {
      out.push({ t: "close", v: c });
      i++;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let s = "";
      while (j < n && src[j] !== '"') {
        if (src[j] === "\\" && j + 1 < n) {
          s += src[j + 1];
          j += 2;
          continue;
        }
        s += src[j++];
      }
      out.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      out.push({ t: "op", v: op });
      i += op.length;
      continue;
    }
    let j = i;
    while (j < n) {
      const d = src[j];
      if (" \t\r\n{}=#\"<>".includes(d) || d === " ") break;
      if ((d === "!" || d === "?") && src[j + 1] === "=") break;
      j++;
    }
    if (j === i) j++; // stray char: consume it as a word so we never loop forever
    out.push({ t: "word", v: src.slice(i, j) });
    i = j;
  }
  return out;
}

export function parse(src: string): Block {
  const toks = tokenize(src);
  let p = 0;

  function parseValue(): Value {
    const t = toks[p];
    if (!t) return "";
    if (t.t === "open") {
      p++;
      return parseBlock(true);
    }
    p++;
    // `rgb { 1 2 3 }`, `hsv { ... }`, `LIST { ... }`
    if (t.t === "word" && toks[p]?.t === "open") {
      p++;
      return { tag: t.v, block: parseBlock(true) };
    }
    return t.v;
  }

  function parseBlock(nested: boolean): Block {
    const entries: Entry[] = [];
    while (p < toks.length) {
      const t = toks[p];
      if (t.t === "close") {
        p++;
        if (nested) return { entries };
        continue; // stray close brace at top level: ignore, like the game does
      }
      if (t.t === "open") {
        p++;
        entries.push({ key: null, op: "", value: parseBlock(true) });
        continue;
      }
      if (t.t === "op") {
        p++;
        continue;
      }
      const next = toks[p + 1];
      if (next && next.t === "op") {
        p += 2;
        entries.push({ key: t.v, op: next.v, value: parseValue() });
      } else {
        p++;
        entries.push({ key: null, op: "", value: t.v });
      }
    }
    return { entries };
  }

  return parseBlock(false);
}

export const isBlock = (v: Value | undefined): v is Block =>
  typeof v === "object" && v !== null && "entries" in v;
export const isTagged = (v: Value | undefined): v is Tagged =>
  typeof v === "object" && v !== null && "tag" in v;

export function get(b: Block | undefined, key: string): Value | undefined {
  if (!b) return undefined;
  const k = key.toLowerCase();
  for (const e of b.entries) if (e.key !== null && e.key.toLowerCase() === k) return e.value;
  return undefined;
}

export function getAll(b: Block | undefined, key: string): Value[] {
  if (!b) return [];
  const k = key.toLowerCase();
  return b.entries.filter((e) => e.key !== null && e.key.toLowerCase() === k).map((e) => e.value);
}

export function getBlock(b: Block | undefined, key: string): Block | undefined {
  const v = get(b, key);
  if (isBlock(v)) return v;
  if (isTagged(v)) return v.block;
  return undefined;
}

export function getStr(b: Block | undefined, key: string): string | undefined {
  const v = get(b, key);
  return typeof v === "string" ? v : undefined;
}

export function getNum(b: Block | undefined, key: string): number | undefined {
  const s = getStr(b, key);
  if (s === undefined) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

/** Bare scalar items of a block: `{ 1 2 3 }` -> ["1","2","3"] */
export function items(b: Block | undefined): string[] {
  if (!b) return [];
  return b.entries.filter((e) => e.key === null && typeof e.value === "string").map((e) => e.value as string);
}

/** Parse a colour value: `{ r g b }`, `rgb { r g b }`, `hsv { h s v }` (0..1) */
export function parseColor(v: Value | undefined): [number, number, number] | undefined {
  if (!v || typeof v === "string") return undefined;
  const tag = isTagged(v) ? v.tag.toLowerCase() : "rgb";
  const nums = items(isTagged(v) ? v.block : v).map(Number);
  if (nums.length < 3 || nums.some((x) => !Number.isFinite(x))) return undefined;
  if (tag === "hsv" || tag === "hsv360") {
    const scale = tag === "hsv360" ? [360, 100, 100] : [1, 1, 1];
    return hsvToRgb(nums[0] / scale[0], nums[1] / scale[1], nums[2] / scale[2]);
  }
  // Some files use 0..1 floats for rgb.
  if (nums.slice(0, 3).every((x) => x <= 1) && nums.slice(0, 3).some((x) => x % 1 !== 0)) {
    return [Math.round(nums[0] * 255), Math.round(nums[1] * 255), Math.round(nums[2] * 255)];
  }
  return [nums[0] | 0, nums[1] | 0, nums[2] | 0];
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][((i % 6) + 6) % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/** Parse a Paradox localisation .yml file into key -> text. */
export function parseLocalisation(src: string, into: Map<string, string> = new Map()): Map<string, string> {
  const re = /^\s*([A-Za-z0-9_.\-]+):\d*\s*"(.*)"\s*(#.*)?$/;
  for (const line of src.split(/\r?\n/)) {
    const m = re.exec(line);
    if (m) into.set(m[1], m[2]);
  }
  return into;
}
