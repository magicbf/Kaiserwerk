// Sections of a script file that Kaiserwerk owns. They sit between two marker comments inside a block
// (for example a dated block of a country's history), so everything around them stays exactly as written.
import { ensureBlock, find, parseSpans } from "./edit.ts";

const mark = (section: string, end: boolean) => `# kaiserwerk:${section} ${end ? "end" : "begin"}`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Put `body` (lines of script) into the managed section `section` of the block at `blockPath`; empty body removes it. */
export function setManaged(src: string, blockPath: string[], section: string, body: string): string {
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length) src = ensureBlock(src, blockPath);
  const node = find(parseSpans(src), blockPath);
  if (!node || node.value.kind !== "block") return src;
  const b = node.value;
  const nl = src.includes("\r\n") ? "\r\n" : "\n";
  const ls = src.lastIndexOf("\n", node.s - 1) + 1;
  const outer = /^[ \t]*/.exec(src.slice(ls))![0];
  const ind = outer + "\t";
  const re = new RegExp(`[ \\t]*${esc(mark(section, false))}[\\s\\S]*?${esc(mark(section, true))}[ \\t]*\\r?\\n?`);
  let inner = src.slice(b.open + 1, b.close).replace(re, "");
  inner = inner.replace(/\s+$/, "");
  if (lines.length) {
    const sec = [mark(section, false), ...lines, mark(section, true)].map((l) => `${ind}${l}`).join(nl);
    inner = `${inner}${nl}${sec}`;
  }
  const after = inner.trim() ? `${inner}${nl}${outer}` : " ";
  return src.slice(0, b.open + 1) + after + src.slice(b.close);
}

/** The lines of a managed section, or "" when there is none. */
export function getManaged(src: string, section: string): string {
  const m = new RegExp(`${esc(mark(section, false))}\\r?\\n([\\s\\S]*?)\\r?\\n?[ \\t]*${esc(mark(section, true))}`).exec(src);
  return m ? m[1].split(/\r?\n/).map((l) => l.trim()).join("\n") : "";
}

/** Same idea at the top level of a file: lines between markers at the end, the rest of the file untouched. */
export function setManagedRoot(src: string, section: string, body: string): string {
  const re = new RegExp(`\\r?\\n?${esc(mark(section, false))}[\\s\\S]*?${esc(mark(section, true))}[ \\t]*\\r?\\n?`);
  const stripped = src.replace(re, "\n").replace(/\s+$/, "");
  const nl = src.includes("\r\n") ? "\r\n" : "\n";
  const lines = body.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return stripped ? stripped + nl : "";
  return `${stripped}${stripped ? nl + nl : ""}${mark(section, false)}${nl}${lines.join(nl)}${nl}${mark(section, true)}${nl}`;
}
