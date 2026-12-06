// Events: the mod's own file is generated completely from this model; script blocks stay as readable text.
import { inner } from "./focus.ts";
import { parseSpans, type SNode, type SVal } from "./edit.ts";

export type EventKind = "country_event" | "news_event" | "state_event";
export const EVENT_KINDS: { id: EventKind; label: string }[] = [
  { id: "country_event", label: "Country event (a pop-up)" },
  { id: "news_event", label: "News event (for everyone)" },
  { id: "state_event", label: "State event" },
];

export interface GameEvent {
  /** full id, e.g. kaiserwerk.3 */
  id: string;
  kind: EventKind;
  /** sprite name, e.g. GFX_report_event_generic_funeral */
  picture: string;
  triggeredOnly: boolean;
  /** random firing: average days, when not triggered only */
  mtthDays: number;
  fireOnce: boolean;
  hidden: boolean;
  trigger: string;
  immediate: string;
  /** effects of each option, in order; the option's name text is `${id}.a`, `.b`, ... */
  options: string[];
}

export const EVENTS_FILE = "events/kaiserwerk_events.txt";
export const NAMESPACE = "kaiserwerk";
export const optionLetter = (i: number) => String.fromCharCode(97 + i);
export const optionKey = (id: string, i: number) => `${id}.${optionLetter(i)}`;

type SBlock = Extract<SVal, { kind: "block" }>;
const scalar = (b: SBlock, key: string) => {
  const n = b.entries.find((e) => e.key?.toLowerCase() === key);
  return n?.value.kind === "scalar" ? n.value.text : undefined;
};
const block = (b: SBlock, key: string): SNode | undefined => b.entries.find((e) => e.key?.toLowerCase() === key && e.value.kind === "block");

export function parseEvents(src: string): GameEvent[] {
  const out: GameEvent[] = [];
  for (const n of parseSpans(src).entries) {
    if (!n.key || !["country_event", "news_event", "state_event"].includes(n.key) || n.value.kind !== "block") continue;
    const b = n.value;
    const id = scalar(b, "id");
    if (!id) continue;
    const mt = block(b, "mean_time_to_happen");
    out.push({
      id,
      kind: n.key as EventKind,
      picture: scalar(b, "picture") ?? "",
      triggeredOnly: scalar(b, "is_triggered_only") === "yes",
      mtthDays: mt && mt.value.kind === "block" ? Number(scalar(mt.value, "days") ?? 30) || 30 : 30,
      fireOnce: scalar(b, "fire_only_once") === "yes",
      hidden: scalar(b, "hidden") === "yes",
      trigger: inner(src, block(b, "trigger")),
      immediate: inner(src, block(b, "immediate")),
      options: b.entries.filter((e) => e.key?.toLowerCase() === "option" && e.value.kind === "block").map((e) => {
        const raw = inner(src, e);
        return raw.split("\n").filter((l, i) => !(i === 0 && /^name\s*=/.test(l.trim()))).join("\n").trim();
      }),
    });
  }
  return out;
}

const body = (text: string, ind: string) => text.trim().split(/\r?\n/).map((l) => `${ind}${l}`).join("\n");

export function writeEvents(events: GameEvent[]): string {
  const parts = events.map((e) => {
    const L = [`${e.kind} = {`, `\tid = ${e.id}`, `\ttitle = ${e.id}.t`, `\tdesc = ${e.id}.d`];
    if (e.picture) L.push(`\tpicture = ${e.picture}`);
    if (e.triggeredOnly) L.push("\tis_triggered_only = yes");
    else L.push("\tmean_time_to_happen = {", `\t\tdays = ${e.mtthDays}`, "\t}");
    if (e.fireOnce) L.push("\tfire_only_once = yes");
    if (e.hidden) L.push("\thidden = yes");
    if (e.trigger.trim()) L.push("\ttrigger = {", body(e.trigger, "\t\t"), "\t}");
    if (e.immediate.trim()) L.push("\timmediate = {", body(e.immediate, "\t\t"), "\t}");
    (e.options.length ? e.options : [""]).forEach((o, i) => {
      L.push("\toption = {", `\t\tname = ${optionKey(e.id, i)}`);
      if (o.trim()) L.push(body(o, "\t\t"));
      L.push("\t}");
    });
    L.push("}");
    return L.join("\n");
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\nadd_namespace = ${NAMESPACE}\n\n${parts.join("\n\n")}\n`;
}

export function upsertEvent(src: string, e: GameEvent): string {
  const all = parseEvents(src);
  const i = all.findIndex((x) => x.id === e.id);
  if (i >= 0) all[i] = e;
  else all.push(e);
  return writeEvents(all);
}
export const removeEvent = (src: string, id: string) => writeEvents(parseEvents(src).filter((e) => e.id !== id));
export function nextEventId(events: GameEvent[]): string {
  let n = 1;
  const taken = new Set(events.map((e) => e.id));
  while (taken.has(`${NAMESPACE}.${n}`)) n++;
  return `${NAMESPACE}.${n}`;
}
