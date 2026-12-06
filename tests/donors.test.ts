import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { categoryOf, cloneEntity, meshDefText, parseAnimFiles, parseEntities, parseMeshDefs } from "../shared/donors.ts";

const G = process.env.KW_GAME ?? "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const gfx = `objectTypes = {\n\tpdxmesh = {\n\t\tname = "t_mesh"\n\t\tfile = "gfx/models/t.mesh"\n\t\tanimation = { id = "idle" type = "t_idle_animation" }\n\t\tanimation = { id = "move" type = "t_move_animation" }\n\t}\n}`;
const asset = `entity = {\n\tname = "t_entity"\n\tpdxmesh = "t_mesh"\n\tstate = { name = "idle" animation = "idle" }\n\tscale = 0.8\n}\nentity = { name = "clone_only" clone = "t_entity" }`;

describe("donors", () => {
  it("parses mesh definitions, entities and animation files", () => {
    const d = parseMeshDefs(gfx);
    expect(d).toEqual([{ name: "t_mesh", file: "gfx/models/t.mesh", animations: [{ id: "idle", type: "t_idle_animation" }, { id: "move", type: "t_move_animation" }] }]);
    const e = parseEntities(asset);
    expect(e.length).toBe(1);
    expect(parseAnimFiles('animation = {\n\tname = "a"\n\tfile = "a.anim"\n}').get("a")).toBe("a.anim");
  });
  it("clones an entity with new names and scale", () => {
    const t = cloneEntity(parseEntities(asset)[0], "x_entity", "x_mesh", 2);
    expect(t).toContain('name = "x_entity"');
    expect(t).toContain('pdxmesh = "x_mesh"');
    expect(t).toContain("scale = 2");
    expect(t).toContain('state = { name = "idle"');
    expect(meshDefText("x_mesh", "gfx/x.mesh", parseMeshDefs(gfx)[0].animations)).toContain('animation = { id = "move" type = "t_move_animation" }');
  });
  it("categories", () => {
    expect(categoryOf("gfx/entities/tanks.gfx")).toBe("Tanks");
    expect(categoryOf("gfx/entities/infantry.gfx")).toBe("Soldiers");
  });
  it.skipIf(!existsSync(G))("reads the game's tank definitions", () => {
    const d = parseMeshDefs(readFileSync(`${G}/gfx/entities/tanks.gfx`, "utf8"));
    const light = d.find((x) => x.name === "ENG_tank_light_mesh")!;
    expect(light.file).toBe("gfx/models/units/tanks/ENG_tank_light.mesh");
    expect(light.animations.map((a) => a.id).sort()).toEqual(["attack", "idle", "move"]);
    const ents = parseEntities(readFileSync(`${G}/gfx/entities/units_tanks.asset`, "utf8"));
    expect(ents.some((e) => e.pdxmesh === "ENG_tank_light_mesh")).toBe(true);
  });
});
