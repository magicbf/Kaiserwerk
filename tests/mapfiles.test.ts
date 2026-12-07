import { describe, expect, it } from "vitest";
import { applyStroke, drawRiver, parseAdjacencies, parsePaint, parseRailways, parseSupply, readBmp, riverPalette, writeAdjacencies, writeBmp, writeDefinition, writeRailways, writeSupply } from "../shared/mapfiles.ts";

describe("map files", () => {
  it("round-trips railways, supply nodes, adjacencies", () => {
    const r = parseRailways("# c\n1 3 10 11 12\n2 2 5 6\n");
    expect(r).toEqual([{ level: 1, provinces: [10, 11, 12] }, { level: 2, provinces: [5, 6] }]);
    expect(parseRailways(writeRailways(r))).toEqual(r);
    expect(parseSupply(writeSupply([{ level: 1, province: 9 }]))).toEqual([{ level: 1, province: 9 }]);
    const a = parseAdjacencies(writeAdjacencies([{ from: 1, to: 2, type: "sea", through: 3, rule: "", comment: "x" }]));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ from: 1, to: 2, type: "sea", through: 3 });
  });
  it("writes definition.csv", () => {
    const t = writeDefinition([{ id: 1, rgb: [1, 2, 3], kind: "land", coastal: true, terrain: "plains", continent: 1, state: 1 }]);
    expect(t.split("\n")[1]).toBe("1;1;2;3;land;true;plains;1");
  });
  it("round-trips 24 and 8 bit bmp with odd widths", () => {
    const d24 = new Uint8Array(5 * 3 * 3).map((_, i) => i * 5);
    const b24 = readBmp(writeBmp({ width: 5, height: 3, bpp: 24, palette: null, data: d24 }));
    expect(Array.from(b24.data)).toEqual(Array.from(d24));
    const d8 = new Uint8Array(5 * 3).map((_, i) => i);
    const b8 = readBmp(writeBmp({ width: 5, height: 3, bpp: 8, palette: riverPalette(), data: d8 }));
    expect(Array.from(b8.data)).toEqual(Array.from(d8));
    expect(Array.from(b8.palette!.subarray(255 * 3, 255 * 3 + 3))).toEqual([122, 122, 122]);
  });
  it("paints strokes and rivers", () => {
    const ids = new Uint16Array(20 * 20);
    applyStroke(ids, 20, 20, { id: 7, radius: 2, pts: [[5, 5], [12, 5]] });
    expect(ids[5 * 20 + 9]).toBe(7);
    expect(ids[15 * 20 + 15]).toBe(0);
    const img = { width: 10, height: 10, bpp: 8 as const, palette: riverPalette(), data: new Uint8Array(100).fill(255) };
    drawRiver(img, { width: 5, pts: [[1, 1], [6, 1]] });
    expect(img.data[1 * 10 + 1]).toBe(0);
    expect(img.data[1 * 10 + 4]).toBe(5);
    expect(parsePaint("not json")).toEqual({ strokes: [], rivers: [] });
  });
});
