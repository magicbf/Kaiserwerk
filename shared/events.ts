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
  /** fire on this day (y.m.d) rather than at random; empty = not date-driven */
  onDate: string;
  /** only for this country (tag); empty = anyone the conditions allow */
  onlyFor: string;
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

const DAY = 86400000;
const toMs = (d: string) => { const [y, m, dd] = d.split(".").map(Number); return Date.UTC(y, (m || 1) - 1, dd || 1); };
const fromMs = (ms: number) => { const d = new Date(ms); return `${d.getUTCFullYear()}.${d.getUTCMonth() + 1}.${d.getUTCDate()}`; };
/** `date > D` fires from the day after D, so the day the person picks is written as the day before. */
export const dayBefore = (d: string) => fromMs(toMs(d) - DAY);
export const dayAfter = (d: string) => fromMs(toMs(d) + DAY);

/** Split the condition text into the date and country the menus set, and what is left. */
export function splitTrigger(raw: string): { onDate: string; onlyFor: string; rest: string } {
  let onDate = "", onlyFor = "";
  const rest: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    const d = /^date\s*>\s*(\d+\.\d+\.\d+)$/.exec(t);
    const o = /^original_tag\s*=\s*([A-Z0-9]{3})$/.exec(t);
    if (d && !onDate) onDate = dayAfter(d[1]);
    else if (o && !onlyFor) onlyFor = o[1];
    else rest.push(line);
  }
  return { onDate, onlyFor, rest: rest.join("\n").trim() };
}

export function parseEvents(src: string): GameEvent[] {
  const out: GameEvent[] = [];
  for (const n of parseSpans(src).entries) {
    if (!n.key || !["country_event", "news_event", "state_event"].includes(n.key) || n.value.kind !== "block") continue;
    const b = n.value;
    const id = scalar(b, "id");
    if (!id) continue;
    const mt = block(b, "mean_time_to_happen");
    const sp = splitTrigger(inner(src, block(b, "trigger")));
    out.push({
      id,
      kind: n.key as EventKind,
      picture: scalar(b, "picture") ?? "",
      triggeredOnly: scalar(b, "is_triggered_only") === "yes",
      mtthDays: mt && mt.value.kind === "block" ? Number(scalar(mt.value, "days") ?? 30) || 30 : 30,
      fireOnce: scalar(b, "fire_only_once") === "yes",
      hidden: scalar(b, "hidden") === "yes",
      onDate: sp.onDate,
      onlyFor: sp.onlyFor,
      trigger: sp.rest,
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
    else L.push("\tmean_time_to_happen = {", `\t\tdays = ${e.onDate ? 1 : e.mtthDays}`, "\t}");
    if (e.fireOnce || e.onDate) L.push("\tfire_only_once = yes");
    if (e.hidden) L.push("\thidden = yes");
    const cond = [e.onDate ? `date > ${dayBefore(e.onDate)}` : "", e.onlyFor ? `original_tag = ${e.onlyFor}` : "", e.trigger.trim()].filter(Boolean).join("\n");
    if (cond) L.push("\ttrigger = {", body(cond, "\t\t"), "\t}");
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
