// Loads the game's model definitions once, and one donor model (skeleton, skin, animations) on demand.
import { categoryOf, parseAnimFiles, parseEntities, parseMeshDefs, type EntityDef, type MeshDef } from "../../shared/donors";
import { child, prop, readMesh, type MeshFile } from "../../shared/pdxmesh";
import { readAnim, readSkeleton, skinnedMeshes, type Anim, type MeshSkin, type Skeleton } from "../../shared/rig";
import { api } from "./api";

export interface Donor { def: MeshDef; category: string; entity: EntityDef }
export interface DonorData {
  file: MeshFile;
  skeleton: Skeleton;
  /** vertices of the donor's skinned meshes together */
  positions: number[];
  normals: number[];
  indices: number[];
  skin: MeshSkin;
}

const norm = (s: string) => s.split("\\").join("/");
let cache: Promise<{ donors: Donor[]; animFiles: Map<string, string> }> | null = null;

export function loadDonors(game: string) {
  cache ??= (async () => {
    const entFiles = (await api.gameListFiles(game, "gfx/entities")).map(norm);
    const defs: { def: MeshDef; category: string }[] = [];
    const ents = new Map<string, EntityDef>();
    for (const rel of entFiles) {
      if (/\.gfx$/i.test(rel)) {
        const t = await api.gameReadFile(game, rel).catch(() => "");
        for (const def of parseMeshDefs(t)) if (/^gfx\/models\/units\//i.test(def.file) && def.animations.length) defs.push({ def, category: categoryOf(rel) });
      } else if (/\.asset$/i.test(rel)) {
        const t = await api.gameReadFile(game, rel).catch(() => "");
        for (const e of parseEntities(t)) if (!ents.has(e.pdxmesh)) ents.set(e.pdxmesh, e);
      }
    }
    const animFiles = new Map<string, string>();
    for (const rel of (await api.gameListFiles(game, "gfx/models/units")).map(norm)) {
      if (!/\.asset$/i.test(rel)) continue;
      const dir = rel.slice(0, rel.lastIndexOf("/"));
      for (const [name, file] of parseAnimFiles(await api.gameReadFile(game, rel).catch(() => ""))) animFiles.set(name, /^gfx\//i.test(file) ? file : `${dir}/${file}`);
    }
    const donors = defs.filter((d) => ents.has(d.def.name)).map((d) => ({ ...d, entity: ents.get(d.def.name)! }));
    return { donors, animFiles };
  })().catch((e) => { cache = null; throw e; });
  return cache;
}

export async function loadDonorMesh(game: string, file: string): Promise<DonorData> {
  const mesh = readMesh(await api.gameReadBinary(game, file));
  const skeleton = readSkeleton(mesh);
  if (!skeleton) throw new Error("This model has no skeleton.");
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], ix: number[] = [], w: number[] = [];
  for (const { node, skin } of skinnedMeshes(mesh)) {
    if (!skin || String(prop(child(node, "material"), "shader")?.values[0]) === "Collision") continue;
    const base = positions.length / 3;
    const p = prop(node, "p")!.values as number[];
    positions.push(...p);
    normals.push(...((prop(node, "n")?.values as number[]) ?? p.map(() => 0)));
    for (const t of prop(node, "tri")!.values as number[]) indices.push(base + t);
    ix.push(...skin.ix);
    w.push(...skin.w);
  }
  if (!positions.length) throw new Error("This model has no skinned mesh.");
  return { file: mesh, skeleton, positions, normals, indices, skin: { perVertex: 4, ix, w } };
}

const anims = new Map<string, Promise<Anim>>();
export function loadAnimation(game: string, path: string): Promise<Anim> {
  if (!anims.has(path)) anims.set(path, api.gameReadBinary(game, path).then((b) => readAnim(readMesh(b))));
  return anims.get(path)!;
}
