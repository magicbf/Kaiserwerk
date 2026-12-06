// The game's own model definitions, used as donors: a new model borrows a donor's skeleton, animations and entity states.
//   gfx/entities/*.gfx    pdxmesh = { name file animation = { id type } ... }
//   gfx/entities/*.asset  entity = { name pdxmesh state = { ... } ... }
//   gfx/models/**/*.asset animation = { name file }
import { parseSpans, type SNode, type SVal } from "./edit.ts";

type SBlock = Extract<SVal, { kind: "block" }>;
const unq = (s: string) => s.replace(/^"|"$/g, "");
const lineStart = (src: string, pos: number) => src.lastIndexOf("\n", pos - 1) + 1;
const scalar = (b: SBlock, k: string) => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === k && e.value.kind === "scalar");
  return n && n.value.kind === "scalar" ? unq(n.value.text) : undefined;
};

export interface AnimRef { id: string; type: string }
export interface MeshDef { name: string; file: string; animations: AnimRef[] }

export function parseMeshDefs(src: string): MeshDef[] {
  const out: MeshDef[] = [];
  const root = parseSpans(src).entries.find((e) => e.key?.toLowerCase() === "objecttypes" && e.value.kind === "block");
  if (!root || root.value.kind !== "block") return out;
  for (const n of root.value.entries) {
    if (n.key?.toLowerCase() !== "pdxmesh" || n.value.kind !== "block") continue;
    const name = scalar(n.value, "name"), file = scalar(n.value, "file");
    if (!name || !file) continue;
    const animations: AnimRef[] = [];
    for (const a of n.value.entries) {
      if (a.key?.toLowerCase() !== "animation" || a.value.kind !== "block") continue;
      const id = scalar(a.value, "id"), type = scalar(a.value, "type");
      if (id && type) animations.push({ id, type });
    }
    out.push({ name, file, animations });
  }
  return out;
}

/** animation object name -> .anim file path (relative to the .asset's folder as written) */
export function parseAnimFiles(src: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const n of parseSpans(src).entries) {
    if (n.key?.toLowerCase() !== "animation" || n.value.kind !== "block") continue;
    const name = scalar(n.value, "name"), file = scalar(n.value, "file");
    if (name && file) m.set(name, file);
  }
  return m;
}

export interface EntityDef { name: string; pdxmesh: string; text: string }

export function parseEntities(src: string): EntityDef[] {
  const out: EntityDef[] = [];
  for (const n of parseSpans(src).entries as SNode[]) {
    if (n.key?.toLowerCase() !== "entity" || n.value.kind !== "block") continue;
    const name = scalar(n.value, "name"), mesh = scalar(n.value, "pdxmesh");
    if (!name || !mesh) continue;
    out.push({ name, pdxmesh: mesh, text: src.slice(lineStart(src, n.s), n.e) });
  }
  return out;
}

/** The donor's entity with a new name and mesh: every state, attachment and scale comes along. */
export function cloneEntity(e: EntityDef, name: string, mesh: string, scale?: number): string {
  let t = e.text.replace(/(\bname\s*=\s*)"[^"]*"/, `$1"${name}"`).replace(/(\bpdxmesh\s*=\s*)"[^"]*"/, `$1"${mesh}"`);
  if (scale !== undefined) t = /\n\s*scale\s*=/.test(t) ? t.replace(/(\n\s*scale\s*=\s*)[-\d.]+/, `$1${scale}`) : t.replace(/\}\s*$/, `\tscale = ${scale}\n}`);
  return t.endsWith("\n") ? t : t + "\n";
}

/** gfx text for a mesh that plays the donor's animations. */
export function meshDefText(name: string, file: string, anims: AnimRef[]): string {
  const lines = anims.map((a) => `\t\tanimation = { id = "${a.id}" type = "${a.type}" }`);
  return `objectTypes = {\n\tpdxmesh = {\n\t\tname = "${name}"\n\t\tfile = "${file}"\n\n${lines.join("\n")}\n\t}\n}\n`;
}

/** What a donor is for, from the file that defines it. */
export function categoryOf(gfxFile: string): string {
  const f = gfxFile.toLowerCase();
  const map: [RegExp, string][] = [
    [/infantry|cavalry/, "Soldiers"], [/tank|land_cruiser|flame|armored_eng/, "Tanks"], [/vehicle|command/, "Trucks and cars"],
    [/howitzer|artillery|railway/, "Artillery"], [/ship|battleship|cruiser/, "Ships"], [/plane/, "Planes"], [/helicopter/, "Helicopters"], [/headquarters/, "Headquarters"],
  ];
  return map.find(([r]) => r.test(f))?.[1] ?? "Other";
}
