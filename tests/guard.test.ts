import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkedWritePath, modRoot } from "../devbridge/modfs.ts";

const GAME = "E:/SteamLibrary/steamapps/common/Hearts of Iron IV";

describe("write guard (pure path checks, nothing is written)", () => {
  it("refuses the game install", () => {
    expect(() => checkedWritePath(path.join(GAME, "history", "x.txt"), GAME)).toThrow(/game install/);
  });
  it("refuses paths outside the mod root, including traversal", () => {
    expect(() => checkedWritePath("C:/Windows/x.txt", GAME)).toThrow(/outside/);
    expect(() => checkedWritePath(path.join(modRoot(), "a", "..", "..", "x.txt"), GAME)).toThrow(/outside/);
  });
  it("allows a file inside a mod folder", () => {
    expect(checkedWritePath(path.join(modRoot(), "my_mod", "history", "x.txt"), GAME)).toContain("my_mod");
  });
});
