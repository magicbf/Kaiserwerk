// Skeletons, skin weights and animations of the game's .mesh and .anim files, and the maths to pose a skinned mesh.
// Skeleton: bones with an index, a parent and "tx" = the inverse bind transform (3x3 rotation, then 3 translation).
// Skin: 4 bone indices and 4 weights per vertex. Animation: per-bone setup pose plus samples, frame by frame.
import { child, prop, type MeshFile, type MeshNode } from "./pdxmesh.ts";

/** Affine transform: 3x3 rotation/scale row-major then translation. v' = R v + t */
export type Xf = number[];
export const IDENTITY: Xf = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

export function mul(a: Xf, b: Xf): Xf {
  const r = new Array(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    r[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i];
  }
  return r;
}

export function fromTRS(t: number[], q: number[], s: number): Xf {
  const [x, y, z, w] = q;
  const n = Math.hypot(x, y, z, w) || 1;
  const [a, b, c, d] = [x / n, y / n, z / n, w / n];
  return [
    (1 - 2 * (b * b + c * c)) * s, 2 * (a * b - c * d) * s, 2 * (a * c + b * d) * s,
    2 * (a * b + c * d) * s, (1 - 2 * (a * a + c * c)) * s, 2 * (b * c - a * d) * s,
    2 * (a * c - b * d) * s, 2 * (b * c + a * d) * s, (1 - 2 * (a * a + b * b)) * s,
    t[0], t[1], t[2],
  ];
}

/** The game stores matrices for row vectors (v * M); the maths here uses column vectors, so the 3x3 part is transposed. */
export const transposeRot = (m: Xf): Xf => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], m[9], m[10], m[11]];

export interface Bone { name: string; index: number; parent: number; inv: Xf }
export interface Skeleton { bones: Bone[] }

function findNode(nodes: MeshNode[], name: string): MeshNode | undefined {
  for (const n of nodes) {
    if (n.name === name) return n;
    const c = findNode(n.children, name);
    if (c) return c;
  }
  return undefined;
}

export function readSkeleton(f: MeshFile): Skeleton | null {
  const sk = findNode(f.nodes, "skeleton");
  if (!sk) return null;
  return {
    bones: sk.children.map((b) => ({
      name: b.name,
      index: (prop(b, "ix")?.values[0] as number) ?? 0,
      parent: (prop(b, "pa")?.values[0] as number) ?? -1,
      inv: transposeRot((prop(b, "tx")?.values as number[]) ?? IDENTITY),
    })),
  };
}

export interface MeshSkin { perVertex: number; ix: number[]; w: number[] }
/** All meshes of a file that carry a skin, in order. */
export function skinnedMeshes(f: MeshFile): { node: MeshNode; skin: MeshSkin | null }[] {
  const out: { node: MeshNode; skin: MeshSkin | null }[] = [];
  const walk = (n: MeshNode) => {
    if (n.name === "mesh") {
      const sk = child(n, "skin");
      out.push({ node: n, skin: sk ? { perVertex: 4, ix: prop(sk, "ix")!.values as number[], w: prop(sk, "w")!.values as number[] } : null });
    }
    n.children.forEach(walk);
  };
  f.nodes.forEach(walk);
  return out;
}

export interface BonePose { t: number[]; q: number[]; s: number; channels: string }
export interface Anim { fps: number; frames: number; bones: { name: string; setup: BonePose }[]; t: number[]; q: number[]; s: number[] }

export function readAnim(f: MeshFile): Anim {
  const info = f.nodes.find((n) => n.name === "info")!;
  const samples = f.nodes.find((n) => n.name === "samples");
  return {
    fps: (prop(info, "fps")?.values[0] as number) ?? 15,
    frames: (prop(info, "sa")?.values[0] as number) ?? 1,
    bones: info.children.map((b) => ({
      name: b.name,
      setup: { t: (prop(b, "t")?.values as number[]) ?? [0, 0, 0], q: (prop(b, "q")?.values as number[]) ?? [0, 0, 0, -1], s: (prop(b, "s")?.values[0] as number) ?? 1, channels: String(prop(b, "sa")?.values[0] ?? "") },
    })),
    t: (prop(samples, "t")?.values as number[]) ?? [],
    q: (prop(samples, "q")?.values as number[]) ?? [],
    s: (prop(samples, "s")?.values as number[]) ?? [],
  };
}

/** Local pose of every skeleton bone at a frame (bones the animation does not mention keep identity). */
export function localPose(anim: Anim, frame: number): Map<string, Xf> {
  const f = ((Math.floor(frame) % anim.frames) + anim.frames) % anim.frames;
  const f2 = (f + 1) % anim.frames;
  const k = frame - Math.floor(frame);
  const out = new Map<string, Xf>();
  const nt = anim.bones.filter((b) => b.setup.channels.includes("t")).length;
  const nq = anim.bones.filter((b) => b.setup.channels.includes("q")).length;
  const ns = anim.bones.filter((b) => b.setup.channels.includes("s")).length;
  let it = 0, iq = 0, is = 0;
  for (const b of anim.bones) {
    let t = b.setup.t, q = b.setup.q, s = b.setup.s;
    if (b.setup.channels.includes("t")) {
      const a = (f * nt + it) * 3, c = (f2 * nt + it) * 3;
      t = [0, 1, 2].map((i) => anim.t[a + i] * (1 - k) + anim.t[c + i] * k);
      it++;
    }
    if (b.setup.channels.includes("q")) {
      const a = (f * nq + iq) * 4, c = (f2 * nq + iq) * 4;
      let dot = 0;
      for (let i = 0; i < 4; i++) dot += anim.q[a + i] * anim.q[c + i];
      const sg = dot < 0 ? -1 : 1;
      q = [0, 1, 2, 3].map((i) => anim.q[a + i] * (1 - k) + anim.q[c + i] * sg * k);
      iq++;
    }
    if (b.setup.channels.includes("s")) {
      s = anim.s[f * ns + is] * (1 - k) + anim.s[f2 * ns + is] * k;
      is++;
    }
    out.set(b.name, fromTRS(t, q, s));
  }
  return out;
}

/** World transform of every bone (indexed like sk.bones) for a local pose. */
export function boneWorlds(sk: Skeleton, local: Map<string, Xf>): Xf[] {
  const world: Xf[] = [];
  const byIndex = new Map(sk.bones.map((b) => [b.index, b]));
  const calc = (b: Bone): Xf => {
    if (world[b.index]) return world[b.index];
    const l = local.get(b.name) ?? IDENTITY;
    const p = b.parent >= 0 && byIndex.get(b.parent) ? calc(byIndex.get(b.parent)!) : IDENTITY;
    return (world[b.index] = mul(p, l));
  };
  sk.bones.forEach(calc);
  return world;
}

/** Skin matrices (world pose times inverse bind) for every skeleton bone. */
export function skinMatrices(sk: Skeleton, local: Map<string, Xf>): Xf[] {
  const world: Xf[] = [];
  const byIndex = new Map(sk.bones.map((b) => [b.index, b]));
  const calc = (b: Bone): Xf => {
    if (world[b.index]) return world[b.index];
    const l = local.get(b.name) ?? IDENTITY;
    const p = b.parent >= 0 && byIndex.get(b.parent) ? calc(byIndex.get(b.parent)!) : IDENTITY;
    return (world[b.index] = mul(p, l));
  };
  return sk.bones.map((b) => mul(calc(b), b.inv));
}

/** Pose vertices with 4-bone skinning. */
export function skinPositions(pos: ArrayLike<number>, skin: MeshSkin, mats: Xf[]): number[] {
  const n = pos.length / 3;
  const out = new Array(pos.length).fill(0);
  for (let v = 0; v < n; v++) {
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    let sw = 0;
    for (let k = 0; k < 4; k++) {
      const w = skin.w[4 * v + k], bi = skin.ix[4 * v + k];
      if (!w || bi < 0 || !mats[bi]) continue;
      const m = mats[bi];
      out[3 * v] += w * (m[0] * x + m[1] * y + m[2] * z + m[9]);
      out[3 * v + 1] += w * (m[3] * x + m[4] * y + m[5] * z + m[10]);
      out[3 * v + 2] += w * (m[6] * x + m[7] * y + m[8] * z + m[11]);
      sw += w;
    }
    if (!sw) { out[3 * v] = x; out[3 * v + 1] = y; out[3 * v + 2] = z; }
  }
  return out;
}

/** Inverse of an affine transform (3x3 + translation). */
export function invert(m: Xf): Xf {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g) || 1;
  const r = [
    (e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det,
    (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det,
    (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det,
  ];
  const t = [m[9], m[10], m[11]];
  return [...r, -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]), -(r[3] * t[0] + r[4] * t[1] + r[5] * t[2]), -(r[6] * t[0] + r[7] * t[1] + r[8] * t[2])];
}

/** Where every bone sits when nothing is animated (the inverse of its inverse bind). */
export function bindWorlds(sk: Skeleton): Xf[] {
  const out: Xf[] = [];
  for (const b of sk.bones) out[b.index] = invert(b.inv);
  return out;
}
