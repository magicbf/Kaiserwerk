// Reading 3D files (glb, gltf, obj) into plain triangles, and the game's own meshes as size references.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { child, prop, readMesh } from "../../shared/pdxmesh";
import type { Geometry } from "../../shared/staticmesh";

export interface Part { name: string; start: number; count: number }
export interface Loaded { geo: Geometry; image: ImageData | null; materials: number; parts: Part[] }

const MAX_TEX = 1024;

function imageData(img: CanvasImageSource & { width: number; height: number }): ImageData | null {
  const k = Math.min(1, MAX_TEX / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d");
  if (!g) return null;
  g.drawImage(img, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}

function flatten(root: THREE.Object3D, flipV: boolean): Loaded {
  root.updateMatrixWorld(true);
  const geo: Geometry = { positions: [], normals: [], uvs: [], indices: [] };
  let image: ImageData | null = null;
  const mats = new Set<THREE.Material>();
  const parts: Part[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), uv = g.getAttribute("uv");
    const base = geo.positions.length / 3;
    parts.push({ name: m.name || m.parent?.name || `part ${parts.length + 1}`, start: base, count: pos.count });
    for (let i = 0; i < pos.count; i++) {
      geo.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      geo.normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      geo.uvs.push(uv ? uv.getX(i) : 0, uv ? (flipV ? 1 - uv.getY(i) : uv.getY(i)) : 0);
    }
    const idx = g.getIndex();
    if (idx) for (let i = 0; i < idx.count; i++) geo.indices.push(base + idx.getX(i));
    else for (let i = 0; i < pos.count; i++) geo.indices.push(base + i);
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      mats.add(mt);
      const map = (mt as THREE.MeshStandardMaterial).map;
      if (!image && map?.image) image = imageData(map.image as HTMLImageElement);
    }
  });
  if (!geo.indices.length) throw new Error("There are no triangles in this file.");
  return { geo, image, materials: mats.size, parts };
}

export async function loadModelFile(file: File): Promise<Loaded> {
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "glb" || ext === "gltf") {
    const data = ext === "glb" ? await file.arrayBuffer() : await file.text();
    const gltf = await new Promise<{ scene: THREE.Object3D }>((ok, no) => new GLTFLoader().parse(data, "", ok, (e) => no(new Error(String((e as unknown as Error).message ?? e)))));
    return flatten(gltf.scene, false); // glTF already has the UV origin at the top, like the game's pictures
  }
  if (ext === "obj") return flatten(new OBJLoader().parse(await file.text()), true);
  throw new Error("Use a .glb, .gltf or .obj file.");
}

/** Triangles of a game mesh (without its collision box), for showing next to a model as a size reference. */
export async function referenceGeometry(bytes: Uint8Array): Promise<THREE.BufferGeometry> {
  const m = readMesh(bytes);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const walk = (n: { name: string; children: typeof m.nodes; props: typeof m.header }) => {
    const mesh = child(n, "mesh");
    if (mesh && String(prop(child(mesh, "material"), "shader")?.values[0]) !== "Collision") {
      const base = pos.length / 3;
      pos.push(...(prop(mesh, "p")!.values as number[]));
      nor.push(...((prop(mesh, "n")?.values as number[]) ?? new Array((prop(mesh, "p")!.values as number[]).length).fill(0)));
      for (const t of prop(mesh, "tri")!.values as number[]) idx.push(base + t);
    }
    n.children.forEach(walk);
  };
  m.nodes.forEach(walk);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "model";
