import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { adjacency, buildRiggedMesh, fitTransform, influence, paintBone, rigidSkin, smoothSkin, transferSkin } from "../shared/rigging.ts";
import { readMesh, writeMesh, child, prop } from "../shared/pdxmesh.ts";
import { readSkeleton, skinnedMeshes } from "../shared/rig.ts";

const G = process.env.KW_GAME ?? "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const quad = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uvs: [0, 1, 1, 1, 0, 0, 1, 0], indices: [0, 1, 3, 0, 3, 2] };

describe("rigging", () => {
  it("paints and smooths weights", () => {
    const s = rigidSkin([2, 2, 2, 2]);
    paintBone(s, [0, 1], 5, 0.5);
    expect(influence(s, 5).map((v) => +v.toFixed(2))).toEqual([0.5, 0.5, 0, 0]);
    paintBone(s, [0], 5, 1);
    expect(influence(s, 5)[0]).toBe(1);
    smoothSkin(s, adjacency(4, quad.indices), 2);
    const w0 = influence(s, 5)[0];
    expect(w0).toBeLessThan(1);
    expect(w0).toBeGreaterThan(0.3);
    for (let v = 0; v < 4; v++) expect(s.w.slice(4 * v, 4 * v + 4).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it("fits a model to a donor", () => {
    const f = fitTransform([0, 0, 0, 1, 2, 1], [10, 5, 10, 14, 9, 14], true);
    expect(f.scale).toBe(2);
    expect(f.offset[1]).toBe(5);
  });
  it.skipIf(!existsSync(G))("copies a soldier's weights onto itself and builds a mesh the game format accepts", () => {
    const donor = readMesh(new Uint8Array(readFileSync(`${G}/gfx/models/units/western_european_infantry.mesh`)));
    const { node, skin } = skinnedMeshes(donor).find((x) => x.skin)!;
    const pos = prop(node, "p")!.values as number[];
    const pick = pos.slice(0, 300);
    const t = transferSkin(pick, pos, skin!);
    // a vertex that is in the donor gets the donor's own bone
    expect(t.ix[0]).toBe(skin!.ix[0]);
    expect(t.w[0]).toBeGreaterThan(0.5);
    const tri = Array.from({ length: pick.length / 3 - 2 }, (_, i) => [0, i + 1, i + 2]).flat();
    const geo = { positions: pick, normals: pick.map(() => 0).map((_, i) => (i % 3 === 1 ? 1 : 0)), uvs: new Array((pick.length / 3) * 2).fill(0), indices: tri };
    const built = buildRiggedMesh("kw_x", donor, geo, t, { diffuse: "d.dds", normal: "n.dds", spec: "s.dds" });
    const back = readMesh(writeMesh(built));
    const sk = readSkeleton(back)!;
    expect(sk.bones.length).toBe(33);
    const shape = back.nodes[0].children[0];
    expect(prop(child(child(shape, "mesh")!, "skin"), "ix")!.values.length).toBe((pick.length / 3) * 4);
    expect(back.nodes[back.nodes.length - 1].name).toBe("locator");
  });
});
