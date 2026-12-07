import { describe, expect, it } from "vitest";
import { nextEventId, parseEvents, removeEvent, upsertEvent, writeEvents, type GameEvent } from "../shared/events.ts";

const e: GameEvent = { id: "kaiserwerk.1", kind: "country_event", picture: "GFX_report_event_generic_funeral", triggeredOnly: true, mtthDays: 30, fireOnce: true, hidden: false, onDate: "", onlyFor: "", trigger: "has_war = no", immediate: "add_stability = 0.05", options: ["add_political_power = 50\nadd_stability = 0.1", "add_war_support = -0.05"] };

describe("events", () => {
  it("round-trips", () => {
    let t = upsertEvent("", e);
    t = upsertEvent(t, { ...e, id: "kaiserwerk.2", triggeredOnly: false, mtthDays: 12, picture: "", trigger: "", immediate: "", options: [""], kind: "news_event" });
    const dated = parseEvents(writeEvents([{ ...e, id: "kaiserwerk.9", triggeredOnly: false, onDate: "1939.3.1", onlyFor: "GER", trigger: "has_war = no" }]))[0];
    expect(dated).toMatchObject({ onDate: "1939.3.1", onlyFor: "GER", trigger: "has_war = no" });
    expect(writeEvents([{ ...e, triggeredOnly: false, onDate: "1939.3.1" }])).toContain("date > 1939.2.28");
    const back = parseEvents(t);
    expect(back[0]).toEqual(e);
    expect(back[1]).toMatchObject({ id: "kaiserwerk.2", kind: "news_event", triggeredOnly: false, mtthDays: 12 });
    expect(nextEventId(back)).toBe("kaiserwerk.3");
    expect(parseEvents(removeEvent(t, "kaiserwerk.1")).map((x) => x.id)).toEqual(["kaiserwerk.2"]);
  });
});
