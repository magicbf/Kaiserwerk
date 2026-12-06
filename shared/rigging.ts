// Giving a model a skeleton: skin weights from parts or copied from a donor, painting, and the rigged .mesh.
import { child, prop, type MeshFile, type MeshNode } from "./pdxmesh.ts";
import { bounds, buildStaticMesh, type Geometry, type MeshTextures } from "./staticmesh.ts";

/** 4 bone indices (-1 = none) and 4 weights per vertex. */
export interface Skin { ix: number[]; w: number[] }

export const emptySkin = (n: number): Skin => ({ ix: new Array(n * 4).fill(-1).map((_, i) => (i % 4 === 0 ? 0 : -1)), w: new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0)) });

/** Every vertex of every part goes to the part's bone. */
export function rigidSkin(vertexBone: number[]): Skin {
  const ix: number[] = [], w: number[] = [];
  for (const b of vertexBone) ix.push(b, -1, -1, -1), w.push(1, 0, 0, 0);
  return { ix, w };
}

function normalizeAt(s: Skin, v: number) {
  const m = new Map<number, number>();
  for (let k = 0; k < 4; k++) {
    const b = s.ix[4 * v + k], w = s.w[4 * v + k];
    if (b >= 0 && w > 0) m.set(b, (m.get(b) ?? 0) + w);
  }
  const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((n, [, w]) => n + w, 0) || 1;
  for (let k = 0; k < 4; k++) {
    s.ix[4 * v + k] = top[k] ? top[k][0] : -1;
    s.w[4 * v + k] = top[k] ? top[k][1] / sum : 0;
  }
}

/** Copy weights from the nearest vertices of a donor mesh (the mesh must already be fitted onto the donor). */
export function transferSkin(target: number[], source: number[], skin: Skin, k = 4): Skin {
  const sb = bounds(source);
  const span = Math.max(sb.max[0] - sb.min[0], sb.max[1] - sb.min[1], sb.max[2] - sb.min[2]) || 1;
  const cell = span / 32;
  const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  const grid = new Map<string, number[]>();
  for (let i = 0; i < source.length / 3; i++) {
    const kk = key(source[3 * i], source[3 * i + 1], source[3 * i + 2]);
    (grid.get(kk) ?? grid.set(kk, []).get(kk)!).push(i);
  }
  const out: Skin = { ix: [], w: [] };
  const n = target.length / 3;
  for (let v = 0; v < n; v++) {
    const x = target[3 * v], y = target[3 * v + 1], z = target[3 * v + 2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let found: { i: number; d: number }[] = [];
    for (let r = 1; r < 40 && found.length < k; r++) {
      found = [];
      for (let a = cx - r; a <= cx + r; a++) for (let b = cy - r; b <= cy + r; b++) for (let c = cz - r; c <= cz + r; c++) {
        const list = grid.get(`${a},${b},${c}`);
        if (!list) continue;
        for (const i of list) found.push({ i, d: Math.hypot(source[3 * i] - x, source[3 * i + 1] - y, source[3 * i + 2] - z) });
      }
    }
    found.sort((p, q) => p.d - q.d);
    const near = found.slice(0, k);
    const acc = new Map<number, number>();
    for (const { i, d } of near) {
      const f = 1 / (d + 1e-4);
      for (let j = 0; j < 4; j++) {
        const bi = skin.ix[4 * i + j], bw = skin.w[4 * i + j];
        if (bi >= 0 && bw > 0) acc.set(bi, (acc.get(bi) ?? 0) + f * bw);
      }
    }
    const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
    for (let j = 0; j < 4; j++) { out.ix.push(top[j] ? top[j][0] : -1); out.w.push(top[j] ? top[j][1] / sum : 0); }
    if (!top.length) { out.ix[4 * v] = 0; out.w[4 * v] = 1; }
  }
  return out;
}

/** Weight of one bone on every vertex (for showing it as colours). */
export function influence(skin: Skin, bone: number): number[] {
  const out: number[] = [];
  for (let v = 0; v < skin.ix.length / 4; v++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (skin.ix[4 * v + k] === bone) w += skin.w[4 * v + k];
    out.push(w);
  }
  return out;
}

/** Push the given vertices toward a bone. amount 1 = fully that bone, 0.3 = a gentle nudge. */
export function paintBone(skin: Skin, vertices: number[], bone: number, amount: number, strengths?: number[]): void {
  vertices.forEach((v, n) => {
    const a = Math.max(0, Math.min(1, amount * (strengths?.[n] ?? 1)));
    for (let k = 0; k < 4; k++) skin.w[4 * v + k] *= 1 - a;
    let slot = -1;
    for (let k = 0; k < 4; k++) if (skin.ix[4 * v + k] === bone) slot = k;
    if (slot < 0) {
      let low = 0;
      for (let k = 1; k < 4; k++) if (skin.ix[4 * v + k] < 0 || skin.w[4 * v + k] < skin.w[4 * v + low]) low = k;
      slot = low;
      skin.ix[4 * v + slot] = bone;
      skin.w[4 * v + slot] = 0;
    }
    skin.w[4 * v + slot] += a;
    normalizeAt(skin, v);
  });
}

/** Neighbouring vertices from the triangle list. */
export function adjacency(n: number, indices: number[]): number[][] {
  const adj: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < indices.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) adj[indices[i + a]].add(indices[i + b]);
  return adj.map((s) => [...s]);
}

/** Average each vertex's weights with its neighbours, so joints bend instead of folding. */
export function smoothSkin(skin: Skin, adj: number[][], rounds = 1, only?: Set<number>): void {
  for (let r = 0; r < rounds; r++) {
    const next: Skin = { ix: skin.ix.slice(), w: skin.w.slice() };
    for (let v = 0; v < adj.length; v++) {
      if (only && !only.has(v)) continue;
      const acc = new Map<number, number>();
      const add = (u: number, f: number) => { for (let k = 0; k < 4; k++) { const b = skin.ix[4 * u + k]; if (b >= 0) acc.set(b, (acc.get(b) ?? 0) + f * skin.w[4 * u + k]); } };
      add(v, 2);
      for (const u of adj[v]) add(u, 1 / Math.max(1, adj[v].length) * 2);
      const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4);
      const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
      for (let k = 0; k < 4; k++) { next.ix[4 * v + k] = top[k] ? top[k][0] : -1; next.w[4 * v + k] = top[k] ? top[k][1] / sum : 0; }
    }
    skin.ix = next.ix;
    skin.w = next.w;
  }
}

const clone = (n: MeshNode): MeshNode => ({ name: n.name, props: n.props.map((p) => ({ ...p, values: [...p.values] as never })), children: n.children.map(clone) });
const findNode = (nodes: MeshNode[], name: string): MeshNode | undefined => {
  for (const n of nodes) { if (n.name === name) return n; const c = findNode(n.children, name); if (c) return c; }
  return undefined;
};

/** A moving model: our triangles and weights on the donor's skeleton and locators. */
export function buildRiggedMesh(name: string, donor: MeshFile, g: Geometry, skin: Skin, tex: MeshTextures): MeshFile {
  const f = buildStaticMesh(name, g, tex);
  const shape = f.nodes[0].children[0];
  const mesh = child(shape, "mesh")!;
  let used = 1;
  for (let v = 0; v < skin.ix.length / 4; v++) used = Math.max(used, skin.ix.slice(4 * v, 4 * v + 4).filter((b, k) => b >= 0 && skin.w[4 * v + k] > 0).length);
  mesh.children.push({ name: "skin", props: [{ name: "bones", type: "i", values: [used] }, { name: "ix", type: "i", values: skin.ix }, { name: "w", type: "f", values: skin.w }], children: [] });
  const sk = findNode(donor.nodes, "skeleton");
  if (!sk) throw new Error("The donor model has no skeleton.");
  shape.children.push(clone(sk));
  const loc = donor.nodes.find((n) => n.name === "locator");
  if (loc) f.nodes[f.nodes.length - 1] = clone(loc);
  return f;
}

/** Scale and move so the model matches the donor: height for people, the longest side for everything else. */
export function fitTransform(model: number[], donor: number[], byHeight: boolean): { scale: number; offset: [number, number, number] } {
  const a = bounds(model), b = bounds(donor);
  const size = (bb: { min: number[]; max: number[] }, k: number) => bb.max[k] - bb.min[k];
  const mine = byHeight ? size(a, 1) : Math.max(size(a, 0), size(a, 1), size(a, 2));
  const theirs = byHeight ? size(b, 1) : Math.max(size(b, 0), size(b, 1), size(b, 2));
  const scale = mine > 0 ? theirs / mine : 1;
  return { scale, offset: [(b.min[0] + b.max[0]) / 2 - ((a.min[0] + a.max[0]) / 2) * scale, b.min[1] - a.min[1] * scale, (b.min[2] + b.max[2]) / 2 - ((a.min[2] + a.max[2]) / 2) * scale] };
}

export const prp = prop;
