// Lossless editing of Paradox script. Edits replace only the exact characters they change,
// so comments, spacing, dated history blocks and hand edits elsewhere in a file survive.

const OPS = ["==", "<=", ">=", "!=", "?=", "=", "<", ">"];

interface Tok {
  t: "word" | "str" | "op" | "open" | "close";
  v: string;
  s: number;
  e: number;
}

export type SVal =
  | { kind: "scalar"; text: string; s: number; e: number }
  | { kind: "block"; entries: SNode[]; open: number; close: number; s: number; e: number; tag?: string };

export interface SNode {
  key: string | null;
  op: string;
  /** start of the entry (key, or value for bare items) */
  s: number;
  /** end of the entry (exclusive) */
  e: number;
  value: SVal;
}

export interface SRoot {
  entries: SNode[];
  open: number;
  close: number;
}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = src.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = src.length;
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
    if (c === "{" || c === "}") {
      out.push({ t: c === "{" ? "open" : "close", v: c, s: i, e: i + 1 });
      i++;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let v = "";
      while (j < n && src[j] !== '"') {
        if (src[j] === "\\" && j + 1 < n) {
          v += src[j + 1];
          j += 2;
          continue;
        }
        v += src[j++];
      }
      out.push({ t: "str", v, s: i, e: Math.min(n, j + 1) });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      out.push({ t: "op", v: op, s: i, e: i + op.length });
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
    if (j === i) j++;
    out.push({ t: "word", v: src.slice(i, j), s: i, e: j });
    i = j;
  }
  return out;
}

export function parseSpans(src: string): SRoot {
  const toks = tokenize(src);
  let p = 0;

  const value = (): SVal => {
    const t = toks[p];
    if (!t) return { kind: "scalar", text: "", s: src.length, e: src.length };
    p++;
    if (t.t === "open") return block(t.s, undefined);
    if (t.t === "word" && toks[p]?.t === "open") {
      const o = toks[p++];
      const b = block(o.s, t.v);
      return { ...b, s: t.s };
    }
    return { kind: "scalar", text: t.v, s: t.s, e: t.e };
  };

  const entries = (nested: boolean): { list: SNode[]; close: number } => {
    const list: SNode[] = [];
    while (p < toks.length) {
      const t = toks[p];
      if (t.t === "close") {
        p++;
        if (nested) return { list, close: t.s };
        continue;
      }
      if (t.t === "open") {
        p++;
        const b = block(t.s, undefined);
        list.push({ key: null, op: "", s: b.s, e: b.e, value: b });
        continue;
      }
      if (t.t === "op") {
        p++;
        continue;
      }
      const next = toks[p + 1];
      if (next?.t === "op") {
        p += 2;
        const v = value();
        list.push({ key: t.v, op: next.v, s: t.s, e: v.e, value: v });
      } else {
        p++;
        list.push({ key: null, op: "", s: t.s, e: t.e, value: { kind: "scalar", text: t.v, s: t.s, e: t.e } });
      }
    }
    return { list, close: src.length };
  };

  const block = (openPos: number, tag: string | undefined): Extract<SVal, { kind: "block" }> => {
    const { list, close } = entries(true);
    return { kind: "block", entries: list, open: openPos, close, s: openPos, e: Math.min(src.length, close + 1), tag };
  };

  const { list } = entries(false);
  return { entries: list, open: -1, close: src.length };
}

type Container = SRoot | Extract<SVal, { kind: "block" }>;
const eq = (a: string | null, b: string) => a !== null && a.toLowerCase() === b.toLowerCase();

export function find(root: Container, path: string[]): SNode | undefined {
  let cur: Container = root;
  let node: SNode | undefined;
  for (let i = 0; i < path.length; i++) {
    node = cur.entries.find((e) => eq(e.key, path[i]));
    if (!node) return undefined;
    if (i < path.length - 1) {
      if (node.value.kind !== "block") return undefined;
      cur = node.value;
    }
  }
  return node;
}

function containerAt(root: SRoot, path: string[]): Container | undefined {
  if (!path.length) return root;
  const n = find(root, path);
  return n?.value.kind === "block" ? n.value : undefined;
}

function lineStart(src: string, pos: number) {
  return src.lastIndexOf("\n", pos - 1) + 1;
}

function indentOf(src: string, pos: number) {
  const ls = lineStart(src, pos);
  return /^[ \t]*/.exec(src.slice(ls))![0];
}

function eol(src: string) {
  return src.includes("\r\n") ? "\r\n" : "\n";
}

/** Indentation used for children of a container. */
function childIndent(src: string, c: Container): string {
  const first = c.entries.find((e) => src.slice(lineStart(src, e.s), e.s).trim() === "");
  if (first) return indentOf(src, first.s);
  if ("open" in c && c.open >= 0) return indentOf(src, c.open) + "\t";
  return "";
}

/** Insert raw entry text at the end of a container, on its own line. */
function insertInto(src: string, c: Container, text: string): string {
  const nl = eol(src);
  const ind = childIndent(src, c);
  if (c.open < 0) {
    // top level
    const body = src.replace(/\s*$/, "");
    return `${body}${body ? nl : ""}${ind}${text}${nl}`;
  }
  // Put the new line before the closing brace, keeping the brace's own indentation.
  const close = c.close;
  const before = src.slice(0, close);
  const closeIndent = indentOf(src, close);
  const braceOnOwnLine = src.slice(lineStart(src, close), close).trim() === "";
  if (braceOnOwnLine) {
    const ls = lineStart(src, close);
    return src.slice(0, ls) + ind + text + nl + closeIndent + src.slice(close);
  }
  return before.replace(/[ \t]*$/, "") + " " + text + " " + src.slice(close);
}

/** Make sure the block at `path` exists (creating `key = { }` parents as needed). */
export function ensureBlock(src: string, path: string[]): string {
  for (let i = 1; i <= path.length; i++) {
    const root = parseSpans(src);
    const n = find(root, path.slice(0, i));
    if (n?.value.kind === "block") continue;
    const parent = containerAt(root, path.slice(0, i - 1));
    if (!parent) throw new Error(`No block at ${path.slice(0, i - 1).join(".")}`);
    if (n) src = removeSpan(src, n.s, n.e); // a scalar where a block belongs: replace it
    const c = containerAt(parseSpans(src), path.slice(0, i - 1))!;
    src = insertInto(src, c, `${path[i - 1]} = {${eol(src)}${childIndent(src, c)}}`);
  }
  return src;
}

export function formatScalar(v: string | number, quote = false): string {
  const s = String(v);
  return !quote && /^[A-Za-z0-9_.\-:@]+$/.test(s) ? s : `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Set `key = value` at `path` (last element is the key). Creates parents if needed. */
export function setValue(src: string, path: string[], value: string | number, quote = false): string {
  const text = formatScalar(value, quote);
  const root = parseSpans(src);
  const n = find(root, path);
  if (n) {
    if (n.value.kind === "scalar" && n.value.text === String(value)) return src;
    return src.slice(0, n.value.s) + text + src.slice(n.value.e);
  }
  src = ensureBlock(src, path.slice(0, -1));
  return insertInto(src, containerAt(parseSpans(src), path.slice(0, -1))!, `${path[path.length - 1]} = ${text}`);
}

/** Remove an entry span, and its whole line when nothing else is on it (a trailing comment goes too). */
function removeSpan(src: string, s: number, e: number): string {
  const ls = lineStart(src, s);
  let le = src.indexOf("\n", e);
  if (le < 0) le = src.length;
  const before = src.slice(ls, s).trim();
  const after = src.slice(e, le).trim();
  if (before === "" && (after === "" || after.startsWith("#"))) return src.slice(0, ls) + src.slice(Math.min(src.length, le + 1));
  // Other entries share the line: drop the span and one space next to it.
  if (src[e] === " ") e++;
  else if (src[s - 1] === " ") s--;
  return src.slice(0, s) + src.slice(e);
}

/** Remove every entry `key` in the block at `blockPath` that matches `pred`. */
export function removeEntries(src: string, blockPath: string[], key: string, pred: (n: SNode) => boolean = () => true): string {
  for (;;) {
    const c = containerAt(parseSpans(src), blockPath);
    if (!c) return src;
    const n = [...c.entries].reverse().find((e) => eq(e.key, key) && pred(e));
    if (!n) return src;
    src = removeSpan(src, n.s, n.e);
  }
}

export function removeValue(src: string, path: string[]): string {
  return removeEntries(src, path.slice(0, -1), path[path.length - 1]);
}

/** Append `key = value` (or raw text when key is null) to the block at `blockPath`. */
export function addEntry(src: string, blockPath: string[], key: string | null, rawValue: string): string {
  src = ensureBlock(src, blockPath);
  return insertInto(src, containerAt(parseSpans(src), blockPath)!, key === null ? rawValue : `${key} = ${rawValue}`);
}

/** Replace the bare items of a list block, e.g. `provinces = { 1 2 3 }`. */
export function setItems(src: string, path: string[], items: (string | number)[]): string {
  src = ensureBlock(src, path);
  const n = find(parseSpans(src), path)!;
  const b = n.value as Extract<SVal, { kind: "block" }>;
  const nl = eol(src);
  const ind = indentOf(src, n.s);
  const inner = items.length ? `${nl}${ind}\t${items.join(" ")} ${nl}${ind}` : " ";
  return src.slice(0, b.open + 1) + inner + src.slice(b.close);
}

export function getItems(src: string, path: string[]): string[] {
  const n = find(parseSpans(src), path);
  if (!n || n.value.kind !== "block") return [];
  return n.value.entries.filter((e) => e.key === null && e.value.kind === "scalar").map((e) => (e.value as { text: string }).text);
}

/** Set `key = <raw text>` at `path`, e.g. a colour block `{ 10 20 30 }`. */
export function setRaw(src: string, path: string[], raw: string): string {
  const n = find(parseSpans(src), path);
  if (n) return src.slice(0, n.value.s) + raw + src.slice(n.value.e);
  return addEntry(src, path.slice(0, -1), path[path.length - 1], raw);
}
