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

import fs from "node:fs";

describe("one mod, one export", () => {
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const srcFiles = walk("src").filter((f) => /\.tsx?$/.test(f));
  it("only the project writes the mod; editors go through apply()", () => {
    const direct = srcFiles.filter((f) => !f.endsWith("lib/api.ts") && !f.endsWith("lib/project.tsx") && /api\.modWriteFiles/.test(fs.readFileSync(f, "utf8")));
    expect(direct).toEqual([]);
  });
  it("every editor module saves through the shared project", () => {
    const editors = srcFiles.filter((f) => /modules\/(Events|Ideas|Decisions|Radio|Tech|Focus|Characters|Units|Equipment|Doctrines|Mio|MapPainter|StartDates|Diplomacy|Gui|Ideologies|Localisation|NewCountry)Module\.tsx$/.test(f));
    expect(editors.length).toBeGreaterThan(15);
    for (const f of editors) expect(fs.readFileSync(f, "utf8"), f).toMatch(/\.apply\(|ops\.|useCountryOps|useStateOps/);
  });
});
