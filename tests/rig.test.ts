import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { readMesh } from "../shared/pdxmesh.ts";
import { localPose, readAnim, readSkeleton, skinMatrices, skinPositions, skinnedMeshes } from "../shared/rig.ts";
import { child, prop } from "../shared/pdxmesh.ts";

const G = process.env.KW_GAME ?? "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const load = (rel: string) => readMesh(new Uint8Array(readFileSync(`${G}/gfx/models/${rel}`)));

/** Posing a mesh in its own setup pose has to give the mesh back: that checks the matrix and quaternion conventions. */
function bindError(meshRel: string, animRel: string): number {
  const m = load(meshRel);
  const sk = readSkeleton(m)!;
  const a = readAnim(load(animRel));
  // frame 0 of an idle clip is not exactly the bind pose, so use the setup poses
  const setup = new Map<string, number[]>();
  const anim = { ...a, frames: 1, t: [], q: [], s: [], bones: a.bones.map((b) => ({ ...b, setup: { ...b.setup, channels: "" } })) };
  for (const [k, v] of localPose(anim, 0)) setup.set(k, v);
  const mats = skinMatrices(sk, setup);
  let worst = 0;
  for (const { node, skin } of skinnedMeshes(m)) {
    if (!skin) continue;
    const pos = prop(node, "p")!.values as number[];
    const out = skinPositions(pos, skin, mats);
    for (let i = 0; i < pos.length; i++) worst = Math.max(worst, Math.abs(out[i] - pos[i]));
  }
  return worst;
}

describe.skipIf(!existsSync(G))("rig", () => {
  it("reads the tank skeleton and skin", () => {
    const m = load("units/tanks/ENG_tank_light.mesh");
    const sk = readSkeleton(m)!;
    expect(sk.bones.length).toBe(24);
    expect(sk.bones[3].name).toBe("turret");
    const s = skinnedMeshes(m).filter((x) => x.skin);
    expect(s.length).toBe(2);
    expect(s[0].skin!.ix.length).toBe((prop(s[0].node, "p")!.values.length / 3) * 4);
  });
  it("setup pose reproduces the tank mesh", () => expect(bindError("units/tanks/ENG_tank_light.mesh", "units/tanks/ENG_tank_light_moving.anim")).toBeLessThan(0.02));
  it("a posed soldier keeps its limbs (edge lengths barely change)", () => {
    const m = load("units/western_european_infantry.mesh");
    const sk = readSkeleton(m)!;
    const an = readAnim(load("units/GER_infantry_idle_rifle.anim"));
    const { node, skin } = skinnedMeshes(m).find((x) => x.skin)!;
    const pos = prop(node, "p")!.values as number[], tri = prop(node, "tri")!.values as number[];
    for (const fr of [0, 20]) {
      const out = skinPositions(pos, skin!, skinMatrices(sk, localPose(an, fr)));
      let sum = 0, n = 0;
      for (let i = 0; i < tri.length; i += 3) {
        const [a, b] = [tri[i], tri[i + 1]];
        const d0 = Math.hypot(pos[3 * a] - pos[3 * b], pos[3 * a + 1] - pos[3 * b + 1], pos[3 * a + 2] - pos[3 * b + 2]);
        const d1 = Math.hypot(out[3 * a] - out[3 * b], out[3 * a + 1] - out[3 * b + 1], out[3 * a + 2] - out[3 * b + 2]);
        sum += Math.abs(d1 - d0) / Math.max(d0, 1e-3); n++;
      }
      expect(sum / n).toBeLessThan(0.15);
    }
  });
  it("animation moves the wheels", () => {
    const a = readAnim(load("units/tanks/ENG_tank_light_moving.anim"));
    expect(a.frames).toBe(40);
    const p0 = localPose(a, 0).get("wheel_01")!, p5 = localPose(a, 5).get("wheel_01")!;
    expect(p0[4]).not.toBeCloseTo(p5[4], 2);
  });
});
void child;
