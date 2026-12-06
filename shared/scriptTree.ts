// A small editable tree for effect and trigger blocks (focus rewards, event options, decisions...).
// The visual editor works on this tree and writes it back as tidy script.
import { parseSpans, type SNode } from "./edit.ts";

export interface ScriptNode {
  key: string | null;
  /** "=", ">", "<", ... */
  op: string;
  /** a scalar, or child entries for a block */
  value: string | ScriptNode[];
  /** scalar was written in quotes */
  quoted?: boolean;
}

function fromSpan(src: string, n: SNode): ScriptNode {
  if (n.value.kind === "block") return { key: n.key, op: n.op || "=", value: n.value.entries.map((e) => fromSpan(src, e)) };
  const raw = src.slice(n.value.s, n.value.e);
  return { key: n.key, op: n.op || "=", value: n.value.text, quoted: raw.startsWith('"') };
}

export function parseScript(body: string): ScriptNode[] {
  const src = body.replace(/^\uFEFF/, "");
  return parseSpans(src).entries.map((e) => fromSpan(src, e));
}

/** True when converting to the tree would lose something (comments). */
export const hasComments = (body: string) => body.replace(/"[^"\n]*"/g, '""').includes("#");

const scalarText = (v: string, quoted?: boolean) => (quoted || v === "" || /[\s{}=#"]/.test(v) ? `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : v);

/** Short blocks such as `{ focus = A }` stay on one line; others get one entry per line. */
export function printScript(nodes: ScriptNode[], indent = ""): string {
  return nodes.map((n) => indent + printNode(n, indent)).join("\n");
}

function printNode(n: ScriptNode, indent: string): string {
  const head = n.key === null ? "" : `${n.key} ${n.op || "="} `;
  if (typeof n.value === "string") return head + scalarText(n.value, n.quoted);
  if (!n.value.length) return `${head}{ }`;
  const simple = n.value.length <= 3 && n.value.every((c) => typeof c.value === "string");
  if (simple) {
    const one = `${head}{ ${n.value.map((c) => printNode(c, "")).join(" ")} }`;
    if (one.length + indent.length <= 72) return one;
  }
  return `${head}{\n${printScript(n.value, indent + "\t")}\n${indent}}`;
}

export const scalar = (n: ScriptNode | undefined) => (n && typeof n.value === "string" ? n.value : undefined);
export const child = (n: ScriptNode, key: string) => (Array.isArray(n.value) ? n.value.find((c) => c.key?.toLowerCase() === key.toLowerCase()) : undefined);
