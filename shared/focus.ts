// National focus trees: reading a common/national_focus file and editing single focuses in place.
import { addEntry, parseSpans, removeEntries, setRaw, setValue, type SNode, type SVal } from "./edit.ts";

type SBlock = Extract<SVal, { kind: "block" }>;

export interface Focus {
  id: string;
  icon: string;
  /** localisation key for the name when it differs from the id */
  text?: string;
  x: number;
  y: number;
  relativeTo: string | null;
  cost: number;
  /** each inner list is one prerequisite block: any one of its focuses is enough (OR); all blocks are needed (AND) */
  prerequisites: string[][];
  exclusive: string[];
  reward: string;
  available: string;
  bypass: string;
  /** which focus_tree / shared_focus block it lives in */
  tree: string;
  shared: boolean;
}

export interface FocusTree {
  id: string;
  country: string;
  focuses: Focus[];
  /** shared_focus ids pulled in with shared_focus = X */
  sharedRefs: string[];
}

export interface FocusFile {
  trees: FocusTree[];
  /** top-level shared_focus blocks (each is a separate subtree) */
  shared: Focus[];
}

const scalar = (b: SBlock | undefined, key: string): string | undefined => {
  const n = b?.entries.find((e) => e.key?.toLowerCase() === key);
  return n?.value.kind === "scalar" ? n.value.text : undefined;
};
/** Body of a block as readable script: common indentation removed. */
export function inner(src: string, n: SNode | undefined): string {
  if (!n || n.value.kind !== "block") return "";
  const lines = src.slice(n.value.open + 1, n.value.close).replace(/\r/g, "").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => /^[\t ]*/.exec(l)![0].replace(/ {4}/g, "\t").length));
  return lines
    .map((l) => l.replace(/^[\t ]*/, (w) => w.replace(/ {4}/g, "\t").slice(Number.isFinite(ind) ? ind : 0)))
    .join("\n")
    .trim();
}

function readFocus(src: string, node: SNode, tree: string, shared: boolean): Focus | null {
  if (node.value.kind !== "block") return null;
  const b = node.value;
  const id = scalar(b, "id");
  if (!id) return null;
  const sub = (k: string) => b.entries.filter((e) => e.key?.toLowerCase() === k);
  const focusList = (n: SNode) => (n.value.kind === "block" ? n.value.entries.filter((e) => e.key === "focus" && e.value.kind === "scalar").map((e) => (e.value as { text: string }).text) : []);
  return {
    id,
    icon: scalar(b, "icon") ?? "",
    text: scalar(b, "text"),
    x: Number(scalar(b, "x") ?? 0) || 0,
    y: Number(scalar(b, "y") ?? 0) || 0,
    relativeTo: scalar(b, "relative_position_id") ?? null,
    cost: Number(scalar(b, "cost") ?? 10) || 10,
    prerequisites: sub("prerequisite").map(focusList).filter((l) => l.length),
    exclusive: sub("mutually_exclusive").flatMap(focusList),
    reward: inner(src, sub("completion_reward")[0]),
    available: inner(src, sub("available")[0]),
    bypass: inner(src, sub("bypass")[0]),
    tree,
    shared,
  };
}

export function parseFocusFile(src: string): FocusFile {
  const root = parseSpans(src);
  const trees: FocusTree[] = [];
  const shared: Focus[] = [];
  for (const e of root.entries) {
    if (e.value.kind !== "block") continue;
    const k = e.key?.toLowerCase();
    if (k === "focus_tree") {
      const b = e.value;
      const id = scalar(b, "id") ?? "focus_tree";
      const country = b.entries.find((x) => x.key === "country");
      const tag = country?.value.kind === "block" ? /tag\s*=\s*([A-Z0-9]{3})/.exec(src.slice(country.value.open, country.value.e))?.[1] ?? "" : "";
      const focuses = b.entries.filter((x) => x.key?.toLowerCase() === "focus").map((x) => readFocus(src, x, id, false)).filter((f): f is Focus => !!f);
      const sharedRefs = b.entries.filter((x) => x.key === "shared_focus" && x.value.kind === "scalar").map((x) => (x.value as { text: string }).text);
      trees.push({ id, country: tag, focuses, sharedRefs });
    } else if (k === "shared_focus") {
      const f = readFocus(src, e, "shared", true);
      if (f) shared.push(f);
    }
  }
  return { trees, shared };
}

/** Grid positions with relative_position_id resolved. */
export function layout(focuses: Focus[]): Map<string, { x: number; y: number }> {
  const byId = new Map(focuses.map((f) => [f.id, f]));
  const out = new Map<string, { x: number; y: number }>();
  const resolve = (f: Focus, depth = 0): { x: number; y: number } => {
    const hit = out.get(f.id);
    if (hit) return hit;
    let pos = { x: f.x, y: f.y };
    const rel = f.relativeTo ? byId.get(f.relativeTo) : undefined;
    if (rel && depth < 64) {
      const r = resolve(rel, depth + 1);
      pos = { x: r.x + f.x, y: r.y + f.y };
    }
    out.set(f.id, pos);
    return pos;
  };
  for (const f of focuses) resolve(f);
  return out;
}

/** Find the `focus = { id = X ... }` (or top-level shared_focus) entry span. */
function findFocusNode(src: string, id: string): SNode | undefined {
  const root = parseSpans(src);
  const isIt = (n: SNode) => n.value.kind === "block" && scalar(n.value, "id") === id;
  for (const e of root.entries) {
    if (e.value.kind !== "block") continue;
    const k = e.key?.toLowerCase();
    if (k === "shared_focus" && isIt(e)) return e;
    if (k === "focus_tree") {
      const f = e.value.entries.find((x) => x.key?.toLowerCase() === "focus" && isIt(x));
      if (f) return f;
    }
  }
  return undefined;
}

/**
 * Edit one focus. `fn` gets the focus as a small document whose single top-level entry is
 * `focus = { ... }` (or `shared_focus = { ... }`); paths inside it start with that key.
 */
export function editFocus(src: string, id: string, fn: (mini: string, key: string) => string): string {
  const n = findFocusNode(src, id);
  if (!n) throw new Error(`No focus ${id} in this file`);
  const mini = src.slice(n.s, n.e);
  return src.slice(0, n.s) + fn(mini, n.key!) + src.slice(n.e);
}

export const setFocusValue = (src: string, id: string, key: string, value: string | number) => editFocus(src, id, (m, k) => setValue(m, [k, key], value));

export function setFocusPosition(src: string, id: string, x: number, y: number): string {
  return editFocus(src, id, (m, k) => setValue(setValue(m, [k, "x"], Math.round(x)), [k, "y"], Math.round(y)));
}

export function setPrerequisites(src: string, id: string, groups: string[][]): string {
  return editFocus(src, id, (m, k) => {
    m = removeEntries(m, [k], "prerequisite");
    for (const g of groups.filter((g) => g.length)) m = addEntry(m, [k], "prerequisite", `{ ${g.map((f) => `focus = ${f}`).join(" ")} }`);
    return m;
  });
}

export function setExclusive(src: string, id: string, ids: string[]): string {
  return editFocus(src, id, (m, k) => {
    m = removeEntries(m, [k], "mutually_exclusive");
    if (ids.length) m = addEntry(m, [k], "mutually_exclusive", `{ ${ids.map((f) => `focus = ${f}`).join(" ")} }`);
    return m;
  });
}

/** Replace the body of a block such as completion_reward with script text. */
export function setFocusBlock(src: string, id: string, key: string, body: string): string {
  return editFocus(src, id, (m, k) => {
    if (!body.trim()) return removeEntries(m, [k], key);
    const lines = body.trim().split(/\r?\n/);
    const indented = lines.map((l) => `\t\t\t${l.replace(/^\s+/, (w) => w.replace(/ {4}/g, "\t"))}`).join("\n");
    return setRaw(m, [k, key], `{\n${indented}\n\t\t}`);
  });
}

export function newFocusText(f: { id: string; icon: string; x: number; y: number; cost: number; relativeTo?: string | null; prerequisite?: string | null }): string {
  return [
    "{",
    `\t\tid = ${f.id}`,
    `\t\ticon = ${f.icon}`,
    ...(f.prerequisite ? [`\t\tprerequisite = { focus = ${f.prerequisite} }`] : []),
    `\t\tx = ${f.x}`,
    `\t\ty = ${f.y}`,
    ...(f.relativeTo ? [`\t\trelative_position_id = ${f.relativeTo}`] : []),
    `\t\tcost = ${f.cost}`,
    "\t\tcompletion_reward = {",
    "\t\t\tadd_political_power = 50",
    "\t\t}",
    "\t}",
  ].join("\n");
}

/** Add a focus to the focus_tree with the given id (the first tree when null). */
export function addFocus(src: string, treeId: string | null, focusText: string): string {
  const root = parseSpans(src);
  const trees = root.entries.filter((e) => e.key?.toLowerCase() === "focus_tree" && e.value.kind === "block");
  const tree = trees.find((t) => scalar(t.value as SBlock, "id") === treeId) ?? trees[0];
  if (!tree) throw new Error("This file has no focus_tree");
  // Address the tree by position: wrap it as its own document, append, splice back.
  const mini = src.slice(tree.s, tree.e);
  const added = addEntry(mini, ["focus_tree"], "focus", focusText);
  return src.slice(0, tree.s) + added + src.slice(tree.e);
}

/** Remove a focus and every reference to it from other focuses' prerequisites and exclusions. */
export function removeFocus(src: string, id: string): string {
  const n = findFocusNode(src, id);
  if (!n) return src;
  // Remove the entry together with its line.
  let s = n.s;
  while (s > 0 && (src[s - 1] === "\t" || src[s - 1] === " ")) s--;
  let e = n.e;
  while (e < src.length && src[e] !== "\n") e++;
  src = src.slice(0, s) + src.slice(Math.min(src.length, e + 1));
  const file = parseFocusFile(src);
  for (const f of [...file.trees.flatMap((t) => t.focuses), ...file.shared]) {
    if (f.prerequisites.some((g) => g.includes(id))) src = setPrerequisites(src, f.id, f.prerequisites.map((g) => g.filter((x) => x !== id)));
    if (f.exclusive.includes(id)) src = setExclusive(src, f.id, f.exclusive.filter((x) => x !== id));
    if (f.relativeTo === id) src = editFocus(src, f.id, (m, k) => removeEntries(m, [k], "relative_position_id"));
  }
  return src;
}

export function newTreeFile(tag: string, treeId: string, firstFocus: string): string {
  return [
    "focus_tree = {",
    `\tid = ${treeId}`,
    "",
    "\tcountry = {",
    "\t\tfactor = 0",
    "\t\tmodifier = {",
    "\t\t\tadd = 10",
    `\t\t\ttag = ${tag}`,
    "\t\t}",
    "\t}",
    "",
    "\tdefault = no",
    "\tcontinuous_focus_position = { x = 50 y = 1200 }",
    "",
    `\tfocus = ${newFocusText({ id: firstFocus, icon: "GFX_goal_generic_political_pressure", x: 5, y: 0, cost: 10 })}`,
    "}",
    "",
  ].join("\n");
}
