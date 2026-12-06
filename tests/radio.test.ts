import { describe, expect, it } from "vitest";
import { getBlock, getStr, parse, getAll, isBlock } from "../shared/script.ts";
import { parseSprites } from "../shared/dds.ts";
import { slugId, stationTexts, type Station } from "../shared/radio.ts";

const st: Station = { id: "kw_radio", title: "Kaiser Radio", songs: [
  { name: "kwr_1", title: "March One", file: "march1.ogg", volume: 0.65, when: "peace", tag: "", seconds: 100 },
  { name: "kwr_2", title: "Battle", file: "b.ogg", volume: 0.8, when: "war", tag: "GER", seconds: 90 },
] };

describe("radio", () => {
  it("writes files the script reader understands", () => {
    const f = stationTexts(st);
    const asset = parse(f["music/kw_radio.asset"]);
    expect(getAll(asset, "music")).toHaveLength(2);
    expect(getStr(getBlock(asset, "music"), "file")).toBe("music/kw_radio/march1.ogg");
    const songs = parse(f["music/kw_radio.txt"]);
    expect(getStr(songs, "music_station")).toBe("kw_radio");
    const second = getAll(songs, "music")[1];
    expect(isBlock(second)).toBe(true);
    expect(f["interface/kw_radio_music.gfx"]).toContain("noOfFrames = 2");
    expect(parseSprites(f["interface/kw_radio_music.gfx"]).get("GFX_kw_radio_album_art")?.frames).toBe(2);
    expect(f["interface/music_station_kw_radio.gui"]).toContain('name = "kw_radio_faceplate"');
    expect(f["localisation/english/replace/kw_radio_music_l_english.yml"]).toContain("kw_radio_TITLE");
    expect(parse(f["interface/music_station_kw_radio.gui"]).entries.length).toBeGreaterThan(0);
  });
  it("makes safe ids", () => expect(slugId("Mein Radio!")).toBe("mein_radio"));
});
