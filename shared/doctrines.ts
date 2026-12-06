// Doctrines: a grand doctrine picks tracks and gives a reward per finished track (milestones);
// a subdoctrine sits on a track and gives a chain of rewards. Both are read into plain fields; effects stay as the
// script text the bonus editor already understands, so nothing the game's own files use is lost.
import { parseSpans, type SNode } from "./edit.ts";

export const GRAND_DIR = "common/doctrines/grand_doctrines/";
export const SUB_DIR = "common/doctrines/subdoctrines/";
export const FOLDERS = [
  { id: "land", label: "Land", xp: "army", tracksFile: "land_doctrine_tracks.txt", sub: "land" },
  { id: "naval", label: "Naval", xp: "navy", tracksFile: "sea_doctrine_tracks.txt", sub: "sea" },
  { id: "air", label: "Air", xp: "air", tracksFile: "air_doctrine_track.txt", sub: "air" },
  { id: "special_forces", label: "Special forces", xp: "army", tracksFile: "special_forces_tracks.txt", sub: "special_forces" },
];
export const grandFile = (folder: string) => `${GRAND_DIR}kaiserwerk_${folder}_doctrines.txt`;
export const subFile = (folder: string) => `${SUB_DIR}${FOLDERS.find((f) => f.id === folder)?.sub ?? folder}/kaiserwerk_subdoctrines.txt`;

export interface Reward { token: string; text: string }
export interface Grand {
  id: string; folder: string; name: string; desc: string; icon: string; xpCost: number; xpType: string;
  tracks: string[]; effects: string; milestones: string[]; extra: string;
}
export interface Sub {
  id: string; track: string; name: string; desc: string; icon: string; xpCost: number; xpType: string;
  effects: string; rewards: Reward[]; extra: string;
}

const scalar = (n: SNode | undefined) => (n && n.value.kind === "scalar" ? n.value.text.replace(/^"|"$/g, "") : "");
const dedent = (t: string) => {
  const lines = t.replace(/\r/g, "").split("\n");
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length));
  return lines.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)).join("\n").trim();
};
function innerOf(src: string, n: SNode): string {
  return n.value.kind === "block" ? dedent(src.slice(n.value.open + 1, n.value.close)) : "";
}

const GRAND_KNOWN = new Set(["folder", "name", "description", "icon", "xp_cost", "xp_type", "tracks", "milestones"]);
const SUB_KNOWN = new Set(["track", "name", "description", "icon", "xp_cost", "xp_type", "rewards"]);
/** blocks the editor keeps as plain script instead of bonus rows */
const EXTRA = new Set(["available", "visible", "ai_will_do", "allow_in_multiple_tracks", "xor", "max_track_rows", "max_track_columns", "mastery", "reward_gfx", "allowed"]);

function split(src: string, kids: SNode[], known: Set<string>) {
  const effects: string[] = [], extra: string[] = [];
  for (const k of kids) {
    if (k.key && known.has(k.key)) continue;
    const from = src.lastIndexOf(String.fromCharCode(10), k.s - 1) + 1;
    (k.key && EXTRA.has(k.key) ? extra : effects).push(dedent(src.slice(from, k.e)));
  }
  return { effects: effects.join("\n"), extra: extra.join("\n") };
}

export function parseGrand(src: string): Grand[] {
  const out: Grand[] = [];
  for (const e of parseSpans(src).entries) {
    if (!e.key || e.value.kind !== "block") continue;
    const kids = e.value.entries;
    const get = (k: string) => kids.find((x) => x.key === k);
    const tr = get("tracks"), ms = get("milestones");
    const { effects, extra } = split(src, kids, GRAND_KNOWN);
    out.push({
      id: e.key, folder: scalar(get("folder")) || "land", name: scalar(get("name")), desc: scalar(get("description")), icon: scalar(get("icon")),
      xpCost: Number(scalar(get("xp_cost"))) || 100, xpType: scalar(get("xp_type")) || "army",
      tracks: tr?.value.kind === "block" ? tr.value.entries.filter((x) => !x.key && x.value.kind === "scalar").map((x) => (x.value as { text: string }).text) : [],
      effects, extra,
      milestones: ms?.value.kind === "block" ? ms.value.entries.filter((x) => x.value.kind === "block").map((x) => innerOf(src, x)) : [],
    });
  }
  return out;
}

export function parseSubs(src: string): Sub[] {
  const out: Sub[] = [];
  for (const e of parseSpans(src).entries) {
    if (!e.key || e.value.kind !== "block") continue;
    const kids = e.value.entries;
    const get = (k: string) => kids.find((x) => x.key === k);
    const rw = get("rewards");
    const { effects, extra } = split(src, kids, SUB_KNOWN);
    const rewards: Reward[] = [];
    if (rw?.value.kind === "block") rw.value.entries.forEach((x, i) => x.value.kind === "block" && rewards.push({ token: x.key ?? `reward_${i + 1}`, text: innerOf(src, x) }));
    const tk = get("track");
    out.push({
      id: e.key, track: tk?.value.kind === "block" ? String((tk.value.entries[0]?.value as { text?: string })?.text ?? "") : scalar(tk), name: scalar(get("name")), desc: scalar(get("description")), icon: scalar(get("icon")),
      xpCost: Number(scalar(get("xp_cost"))) || 100, xpType: scalar(get("xp_type")) || "army", effects, extra, rewards,
    });
  }
  return out;
}

const block = (ind: string, key: string, text: string) => {
  const body = text.trim() ? text.trim().split("\n").map((l) => `${ind}\t${l}`).join("\n") : "";
  return `${ind}${key} = {${body ? "\n" + body + "\n" + ind : " "}}`;
};
const lines = (ind: string, text: string) => (text.trim() ? text.trim().split("\n").map((l) => `${ind}${l}`).join("\n") : "");

export function writeGrand(list: Grand[]): string {
  const body = list.map((g) => {
    const L = [`${g.id} = {`, `\tfolder = ${g.folder}`, `\tname = ${g.id}`, `\tdescription = ${g.id}_desc`, `\ticon = ${g.icon || "GFX_doctrine_mobile_warfare_medium"}`, `\txp_cost = ${g.xpCost}`, `\txp_type = ${g.xpType}`];
    const ex = lines("\t", g.extra || "available = {\n\talways = yes\n}");
    if (ex) L.push(ex);
    L.push(block("\t", "tracks", g.tracks.join("\n")));
    const ef = lines("\t", g.effects);
    if (ef) L.push(ef);
    L.push("\tmilestones = {", ...g.tracks.map((_, i) => block("\t\t", "", g.milestones[i] ?? "").replace(/^\t\t = /, "\t\t")), "\t}", "}");
    return L.join("\n");
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\n${body.join("\n\n")}\n`;
}

export function writeSubs(list: Sub[]): string {
  const body = list.map((s) => {
    const L = [`${s.id} = {`, `\ttrack = ${s.track}`, `\tname = ${s.id}`, `\tdescription = ${s.id}_desc`, `\ticon = ${s.icon || "GFX_doctrine_armored_spearhead_medium"}`, `\txp_cost = ${s.xpCost}`, `\txp_type = ${s.xpType}`];
    const ex = lines("\t", s.extra || "available = {\n\talways = yes\n}");
    if (ex) L.push(ex);
    const ef = lines("\t", s.effects);
    if (ef) L.push(ef);
    L.push("\trewards = {", ...s.rewards.map((r) => block("\t\t", r.token, r.text)), "\t}", "}");
    return L.join("\n");
  });
  return `# Written by Kaiserwerk. Change these in the app; edits made here by hand are overwritten.\n${body.join("\n\n")}\n`;
}

export function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  return i >= 0 ? list.map((x, k) => (k === i ? item : x)) : [...list, item];
}

export const rewardKey = (subId: string, token: string) => `${subId}_${token}`;
export const emptyReward = (i: number): Reward => ({ token: `reward_${i + 1}`, text: "" });
