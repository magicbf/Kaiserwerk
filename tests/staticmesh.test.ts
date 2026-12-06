import { describe, expect, it } from "vitest";
import { buildStaticMesh, entityFiles, tangents } from "../shared/staticmesh.ts";
import { child, prop, readMesh, writeMesh } from "../shared/pdxmesh.ts";

const quad = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uvs: [0, 1, 1, 1, 0, 0, 1, 0], indices: [0, 1, 3, 0, 3, 2] };

describe("static mesh", () => {
  it("builds a file the reader accepts, with the game's layout", () => {
    const m = readMesh(writeMesh(buildStaticMesh("x", quad, { diffuse: "d.dds", normal: "n.dds", spec: "s.dds" })));
    expect(m.nodes.map((n) => n.name)).toEqual(["object", "locator"]);
    const shape = m.nodes[0].children[0];
    const mesh = child(shape, "mesh")!;
    expect(mesh.props.map((p) => p.name)).toEqual(["p", "n", "ta", "u0", "tri"]);
    expect(prop(mesh, "ta")!.values.length).toBe(16);
    expect(prop(child(mesh, "material"), "shader")!.values[0]).toBe("PdxMeshAdvanced");
    expect(prop(child(m.nodes[0].children[1].children[0], "material"), "shader")!.values[0]).toBe("Collision");
    expect(prop(child(mesh, "aabb"), "max")!.values).toEqual([1, 1, 0]);
  });
  it("tangents follow u", () => {
    const t = tangents(quad);
    expect(t[0]).toBeCloseTo(1);
    expect(Math.abs(t[3])).toBe(1);
  });
  it("entity text", () => {
    const e = entityFiles("kw_tower", "gfx/models/kaiserwerk/kw_tower.mesh", 0.8);
    expect(e.gfx).toContain('name = "kw_tower_mesh"');
    expect(e.asset).toContain('name = "kw_tower_entity"');
    expect(e.asset).toContain("scale = 0.8");
  });
});
