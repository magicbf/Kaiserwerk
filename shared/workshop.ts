// Getting a mod ready for the Steam Workshop: what is missing, the description, and the steamcmd upload files.
import { getBlock, getStr, items, parse } from "./script.ts";
import type { Summary } from "./summary.ts";

export const HOI4_APPID = "394360";
export const SUGGESTED_TAGS = ["Alternative History", "Balance", "Events", "Fixes", "Gameplay", "Graphics", "Historical", "Map", "Military", "National Focuses", "Sound", "Technologies", "Translation", "Utilities"];

export interface Check { ok: boolean; label: string; hint?: string }

export function readiness(descriptor: string, hasThumbnail: boolean, fileCount: number): Check[] {
  const b = parse(descriptor);
  const tags = items(getBlock(b, "tags"));
  return [
    { ok: !!getStr(b, "name")?.trim(), label: "The mod has a name", hint: "Set it under Mod details." },
    { ok: !!getStr(b, "version")?.trim(), label: "The mod has a version", hint: "Set it under Mod details, e.g. 1.0.0." },
    { ok: /^\d+\.\d+/.test(getStr(b, "supported_version") ?? ""), label: "It says which game version it is for", hint: 'Use a wildcard like "1.20.*".' },
    { ok: tags.length > 0, label: "It has at least one tag", hint: "Tags help people find it. Add them under Mod details." },
    { ok: hasThumbnail && /thumbnail\.png/i.test(getStr(b, "picture") ?? ""), label: "It has a picture (thumbnail.png)", hint: "Make one below." },
    { ok: fileCount > 1, label: "The mod has content", hint: "Add something to it first." },
  ];
}

export function suggestTags(s: Summary): string[] {
  const t = new Set<string>();
  if (s.focuses) t.add("National Focuses");
  if (s.techs) t.add("Technologies");
  if (s.events || s.decisions) t.add("Events");
  if (s.stations || s.songs) t.add("Sound");
  if (s.states) t.add("Map");
  if (s.characters || s.countries) t.add("Alternative History");
  if (s.spirits) t.add("Gameplay");
  return [...t];
}

/** A first draft of the Workshop page, in the Steam text format. */
export function describeMod(name: string, s: Summary): string {
  const rows: [string, number][] = [
    ["new countries", s.countries], ["states changed or added", s.states], ["focus trees", s.focusTrees], ["focuses", s.focuses],
    ["technologies", s.techs], ["characters", s.characters], ["national spirits", s.spirits], ["events", s.events], ["decisions", s.decisions],
    ["radio stations", s.stations], ["songs", s.songs],
  ];
  const lines = rows.filter(([, n]) => n > 0).map(([l, n]) => `[*] ${n} ${l}`);
  return [`[h1]${name}[/h1]`, "", "[b]What is in it[/b]", ...(lines.length ? ["[list]", ...lines, "[/list]"] : ["(describe your mod here)"]), "", "[b]Notes[/b]", "[list]", "[*] Made with Kaiserwerk, a free HOI4 modding studio.", "[/list]"].join("\n");
}

const q = (s: string) => s.replace(/"/g, "'").replace(/\\/g, "/");

export interface VdfOpts { contentFolder: string; preview: string; title: string; description: string; changeNote: string; visibility: 0 | 1 | 2 | 3; publishedFileId?: string }

export function workshopVdf(o: VdfOpts): string {
  return [
    '"workshopitem"',
    "{",
    `\t"appid"\t\t"${HOI4_APPID}"`,
    `\t"publishedfileid"\t"${o.publishedFileId?.trim() || "0"}"`,
    `\t"contentfolder"\t"${q(o.contentFolder)}"`,
    `\t"previewfile"\t"${q(o.preview)}"`,
    `\t"visibility"\t"${o.visibility}"`,
    `\t"title"\t\t"${q(o.title)}"`,
    `\t"description"\t"${q(o.description).replace(/\r?\n/g, "\\n")}"`,
    `\t"changenote"\t"${q(o.changeNote)}"`,
    "}",
    "",
  ].join("\n");
}

/** Never holds a password: steamcmd asks for it itself. */
export const uploadScript = (vdfName: string) =>
  [
    "@echo off",
    "rem Uploads the mod with steamcmd. Run it as:  upload.cmd YOUR_STEAM_LOGIN_NAME",
    "rem steamcmd asks for your password and Steam Guard code itself; Kaiserwerk never sees them.",
    "if \"%~1\"==\"\" (echo Give your Steam login name: upload.cmd NAME & exit /b 1)",
    `steamcmd +login %1 +workshop_build_item "%~dp0${vdfName}" +quit`,
    "pause",
    "",
  ].join("\r\n");
