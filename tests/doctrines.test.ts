import { describe, expect, it } from "vitest";
import { parseGrand, parseSubs, writeGrand, writeSubs } from "../shared/doctrines.ts";

const GRAND = `new_mobile_warfare = {
    folder = land
    name = GRAND_DOCTRINE_MOBILE_WARFARE
    description = GRAND_DOCTRINE_MOBILE_WARFARE_DESC
    icon = GFX_doctrine_mobile_warfare_medium
    available = { always = yes }
    xp_cost = 100
    xp_type = army
    tracks = { infantry armor }
    planning_speed = 0.20
    enable_tactic = tactic_unexpected_thrust
    milestones = {
        {
            org_loss_when_moving = -0.15
            effect = { set_variable = { a = 1 } }
        }
        {
            category_army = { breakthrough = 0.15 }
        }
    }
}`;
const SUB = `armored_spearhead = {
    track = armor
    name = SUBDOCTRINE_ARMORED_SPEARHEAD
    icon = GFX_x
    xp_cost = 100
    xp_type = army
    available = { always = yes }
    enable_tactic = tactic_breakthrough
    rewards = {
        force_concentration = {
            category_tanks = { max_organisation = 2 }
        }
        tactical = {
            armor_value = 1
        }
    }
}`;

describe("doctrines", () => {
  it("reads a grand doctrine", () => {
    const [g] = parseGrand(GRAND);
    expect(g).toMatchObject({ id: "new_mobile_warfare", folder: "land", xpCost: 100, tracks: ["infantry", "armor"] });
    expect(g.effects).toContain("planning_speed = 0.20");
    expect(g.extra).toContain("available");
    expect(g.milestones).toHaveLength(2);
    expect(g.milestones[0]).toContain("org_loss_when_moving = -0.15");
  });
  it("writes it so it reads back the same", () => {
    const [g] = parseGrand(GRAND);
    const back = parseGrand(writeGrand([g]))[0];
    expect(back.tracks).toEqual(g.tracks);
    expect(back.milestones).toEqual(g.milestones);
    expect(back.effects).toBe(g.effects);
    expect(back.name).toBe("new_mobile_warfare");
  });
  it("reads and writes a subdoctrine with rewards", () => {
    const [s] = parseSubs(SUB);
    expect(s).toMatchObject({ id: "armored_spearhead", track: "armor" });
    expect(s.rewards.map((r) => r.token)).toEqual(["force_concentration", "tactical"]);
    const back = parseSubs(writeSubs([s]))[0];
    expect(back.rewards).toEqual(s.rewards);
    expect(back.effects).toBe(s.effects);
  });
});
