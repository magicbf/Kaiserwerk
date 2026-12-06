// A still (unanimated) model for the game: .mesh from plain triangles, plus the text files that make it an entity.
// Layout copied from the game's own building meshes: object > shape > mesh {p n ta u0 tri aabb material}, and a box
// shape with the "Collision" shader that the game uses for clicking.
import type { MeshFile, MeshNode } from "./pdxmesh.ts";

export interface Geometry { positions: number[]; normals: number[]; uvs: number[]; indices: number[] }
export interface MeshTextures { diffuse: string; normal: string; spec: string }

const f = (name: string, values: number[]) => ({ name, type: "f" as const, values });
const s = (name: string, v: string) => ({ name, type: "s" as const, values: [v] });

export function bounds(pos: number[]): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
  return { min, max };
}

/** Tangent (xyz) and handedness (w) per vertex from the UVs. */
export function tangents(g: Geometry): number[] {
  const n = g.positions.length / 3;
  const tan = new Array(n * 3).fill(0), bit = new Array(n * 3).fill(0);
  for (let i = 0; i < g.indices.length; i += 3) {
    const [a, b, c] = [g.indices[i], g.indices[i + 1], g.indices[i + 2]];
    const p = (v: number, k: number) => g.positions[3 * v + k];
    const u = (v: number, k: number) => g.uvs[2 * v + k];
    const e1 = [0, 1, 2].map((k) => p(b, k) - p(a, k)), e2 = [0, 1, 2].map((k) => p(c, k) - p(a, k));
    const du1 = u(b, 0) - u(a, 0), dv1 = u(b, 1) - u(a, 1), du2 = u(c, 0) - u(a, 0), dv2 = u(c, 1) - u(a, 1);
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-12) continue;
    const r = 1 / det;
    for (const v of [a, b, c])
      for (let k = 0; k < 3; k++) {
        tan[3 * v + k] += (e1[k] * dv2 - e2[k] * dv1) * r;
        bit[3 * v + k] += (e2[k] * du1 - e1[k] * du2) * r;
      }
  }
  const out: number[] = [];
  for (let v = 0; v < n; v++) {
    const nn = [g.normals[3 * v], g.normals[3 * v + 1], g.normals[3 * v + 2]];
    let t = [tan[3 * v], tan[3 * v + 1], tan[3 * v + 2]];
    const d = t[0] * nn[0] + t[1] * nn[1] + t[2] * nn[2];
    t = t.map((x, k) => x - nn[k] * d);
    let len = Math.hypot(t[0], t[1], t[2]);
    if (len < 1e-8) {
      // any direction across the normal
      t = Math.abs(nn[1]) < 0.9 ? [-nn[2], 0, nn[0]] : [1, 0, 0];
      len = Math.hypot(t[0], t[1], t[2]) || 1;
    }
    t = t.map((x) => x / len);
    const cr = [nn[1] * t[2] - nn[2] * t[1], nn[2] * t[0] - nn[0] * t[2], nn[0] * t[1] - nn[1] * t[0]];
    const w = cr[0] * bit[3 * v] + cr[1] * bit[3 * v + 1] + cr[2] * bit[3 * v + 2] < 0 ? -1 : 1;
    out.push(t[0], t[1], t[2], w);
  }
  return out;
}

function collisionBox(min: number[], max: number[]): MeshNode {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const p = [x0, y0, z0, x1, y0, z0, x0, y1, z0, x1, y1, z0, x0, y0, z1, x1, y0, z1, x0, y1, z1, x1, y1, z1];
  // outward, counter-clockwise seen from outside
  const tri = [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3];
  return {
    name: "pCubeShape1",
    props: [],
    children: [{
      name: "mesh",
      props: [f("p", p), { name: "tri", type: "i", values: tri }],
      children: [
        { name: "aabb", props: [f("min", min), f("max", max)], children: [] },
        { name: "material", props: [s("shader", "Collision")], children: [] },
      ],
    }],
  };
}

export function buildStaticMesh(name: string, g: Geometry, tex: MeshTextures, shader = "PdxMeshAdvanced"): MeshFile {
  const { min, max } = bounds(g.positions);
  const shape: MeshNode = {
    name: `${name}Shape`,
    props: [],
    children: [{
      name: "mesh",
      props: [f("p", g.positions), f("n", g.normals), f("ta", tangents(g)), f("u0", g.uvs), { name: "tri", type: "i", values: g.indices }],
      children: [
        { name: "aabb", props: [f("min", min), f("max", max)], children: [] },
        { name: "material", props: [s("shader", shader), s("diff", tex.diffuse), s("n", tex.normal), s("spec", tex.spec)], children: [] },
      ],
    }],
  };
  return {
    header: [{ name: "pdxasset", type: "i", values: [1, 0] }],
    nodes: [{ name: "object", props: [], children: [shape, collisionBox(min, max)] }, { name: "locator", props: [], children: [] }],
  };
}

export const entityName = (id: string) => `${id}_entity`;
export const meshName = (id: string) => `${id}_mesh`;

/** gfx/entities/<id>.gfx and .asset */
export function entityFiles(id: string, meshPath: string, scale: number): { gfx: string; asset: string } {
  return {
    gfx: `objectTypes = {\n\tpdxmesh = {\n\t\tname = "${meshName(id)}"\n\t\tfile = "${meshPath}"\n\t}\n}\n`,
    asset: `# Written by Kaiserwerk\nentity = {\n\tname = "${entityName(id)}"\n\tpdxmesh = "${meshName(id)}"\n\tscale = ${Math.round(scale * 1e4) / 1e4}\n}\n`,
  };
}
