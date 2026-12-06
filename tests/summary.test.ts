import { describe, expect, it } from "vitest";
import { upsertIdea } from "../shared/ideas.ts";
import { upsertEvent } from "../shared/events.ts";
import { summarise } from "../shared/summary.ts";

describe("summary", () => {
  it("counts what a mod holds", () => {
    const files = new Map<string, string>();
    files.set("common/ideas/kaiserwerk_spirits.txt", upsertIdea("", { id: "a", picture: "", tag: "", modifiers: [] }));
    files.set("events/kaiserwerk_events.txt", upsertEvent("", { id: "kaiserwerk.1", kind: "country_event", picture: "", triggeredOnly: true, mtthDays: 30, fireOnce: false, hidden: false, trigger: "", immediate: "", options: [""] }));
    files.set("music/x.kwradio.json", JSON.stringify({ id: "x", title: "X", songs: [{}, {}] }));
    files.set("common/characters/broken.txt", "characters = { {{{ ");
    const s = summarise(files);
    expect([s.spirits, s.events, s.stations, s.songs]).toEqual([1, 1, 1, 2]);
  });
});
