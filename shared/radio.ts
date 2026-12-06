// A custom radio station: the files the game needs for a station with its own songs.
// Songs are .ogg files; everything else is text generated from this model.
export type PlayWhen = "always" | "peace" | "war";

export interface Song {
  /** internal name, unique: kwr_<station>_<n>_<slug> */
  name: string;
  /** shown in the music player */
  title: string;
  /** file name inside music/<station>/ */
  file: string;
  volume: number;
  when: PlayWhen;
  /** only plays for this country when set */
  tag: string;
  seconds: number;
}

export interface Station {
  /** short id used in file names: letters, digits, underscore */
  id: string;
  title: string;
  songs: Song[];
}

export const stationFile = (id: string, ext: string) => `music/${id}.${ext}`;
export const songPath = (st: string, file: string) => `music/${st}/${file}`;
export const settingsFile = (id: string) => `music/${id}.kwradio.json`;
export const guiFile = (id: string) => `interface/music_station_${id}.gui`;
export const gfxFile = (id: string) => `interface/${id}_music.gfx`;
export const albumSprite = (id: string) => `GFX_${id}_album_art`;
export const albumTexture = (id: string) => `gfx/interface/topbar/musicplayer/${id}_album_art.dds`;
export const stationLocFile = (id: string) => `localisation/english/replace/${id}_music_l_english.yml`;

export const slugId = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "radio";

export function assetText(st: Station): string {
  return st.songs
    .map((s) => `music = {\n\tname = "${s.name}"\n\tfile = "${songPath(st.id, s.file)}"\n\tvolume = ${s.volume}\n}`)
    .join("\n\n") + "\n";
}

export function songsText(st: Station): string {
  const body = st.songs.map((s) => {
    const mods: string[] = [];
    if (s.when === "peace") mods.push("\t\tmodifier = {\n\t\t\tfactor = 0\n\t\t\thas_war = yes\n\t\t}");
    if (s.when === "war") mods.push("\t\tmodifier = {\n\t\t\tfactor = 0\n\t\t\thas_war = no\n\t\t}");
    if (s.tag) mods.push(`\t\tmodifier = {\n\t\t\tfactor = 0\n\t\t\tNOT = { original_tag = ${s.tag} }\n\t\t}`);
    return `music = {\n\tsong = "${s.name}"\n\tchance = {\n\t\tfactor = 1\n${mods.join("\n")}\n\t}\n}`;
  });
  return `music_station = "${st.id}"\n\n${body.join("\n\n")}\n`;
}

/** The station's player window and its tile in the station list, built from the game's own player sprites. */
export function guiText(id: string): string {
  const btn = (name: string, x: number, sprite: string, tip?: string) => `\t\tbuttonType = {\n\t\t\tname = "${name}"\n\t\t\tposition = { x = ${x} y = 20 }\n\t\t\tquadTextureSprite = "${sprite}"\n\t\t\tbuttonFont = "Main_14_black"\n\t\t\tOrientation = "LOWER_LEFT"\n\t\t\tclicksound = click_close\n${tip ? `\t\t\tpdx_tooltip = "${tip}"\n` : ""}\t\t}`;
  const text = (name: string, x: number, y: number, font: string, w: number, t: string, center = false) => `\t\tinstantTextboxType = {\n\t\t\tname = "${name}"\n\t\t\tposition = { x = ${x} y = ${y} }\n\t\t\tfont = "${font}"\n\t\t\ttext = "${t}"\n\t\t\tmaxWidth = ${w}\n\t\t\tmaxHeight = 25\n${center ? "\t\t\tformat = center\n" : ""}\t\t}`;
  return `guiTypes = {
\tcontainerWindowType = {
\t\tname = "${id}_faceplate"
\t\tposition = { x = 0 y = 0 }
\t\tsize = { width = 590 height = 46 }

\t\ticonType = {
\t\t\tname = "musicplayer_header_bg"
\t\t\tspriteType = "GFX_musicplayer_header_bg"
\t\t\tposition = { x = 0 y = 0 }
\t\t\talwaystransparent = yes
\t\t}

${text("track_name", 72, 20, "hoi_20b", 450, "Track", true)}

${text("track_elapsed", 124, 30, "hoi_18b", 50, "00:00", true)}

${text("track_duration", 420, 30, "hoi_18b", 50, "00:00", true)}

${btn("prev_button", 220, "GFX_musicplayer_previous_button", "MUSICPLAYER_PREV")}

${btn("play_button", 263, "GFX_musicplayer_play_pause_button")}

${btn("next_button", 336, "GFX_musicplayer_next_button", "MUSICPLAYER_NEXT")}

\t\textendedScrollbarType = {
\t\t\tname = "volume_slider"
\t\t\tposition = { x = 100 y = 45 }
\t\t\tsize = { width = 75 height = 18 }
\t\t\ttileSize = { width = 12 height = 12 }
\t\t\tmaxValue = 100
\t\t\tminValue = 0
\t\t\tstepSize = 1
\t\t\tstartValue = 50
\t\t\thorizontal = yes
\t\t\torientation = lower_left
\t\t\torigo = lower_left
\t\t\tsetTrackFrameOnChange = yes

\t\t\tslider = {
\t\t\t\tname = "Slider"
\t\t\t\tquadTextureSprite = "GFX_scroll_drager"
\t\t\t\tposition = { x = 0 y = 1 }
\t\t\t\tpdx_tooltip = "MUSICPLAYER_ADJUST_VOL"
\t\t\t}

\t\t\ttrack = {
\t\t\t\tname = "Track"
\t\t\t\tquadTextureSprite = "GFX_volume_track"
\t\t\t\tposition = { x = 0 y = 3 }
\t\t\t\talwaystransparent = yes
\t\t\t\tpdx_tooltip = "MUSICPLAYER_ADJUST_VOL"
\t\t\t}
\t\t}

${btn("shuffle_button", 425, "GFX_toggle_shuffle_buttons")}
\t}

\tcontainerWindowType = {
\t\tname = "${id}_stations_entry"
\t\tsize = { width = 162 height = 130 }

\t\tcheckBoxType = {
\t\t\tname = "select_station_button"
\t\t\tposition = { x = 0 y = 0 }
\t\t\tquadTextureSprite = "${albumSprite(id)}"
\t\t\tclicksound = decisions_ui_button
\t\t}
\t}
}
`;
}

export const gfxText = (id: string) => `spriteTypes = {\n\tspriteType = {\n\t\tname = "${albumSprite(id)}"\n\t\ttexturefile = "${albumTexture(id)}"\n\t\tnoOfFrames = 2\n\t}\n}\n`;

/** Every text file for the station (the .ogg files and the album art are added by the app). */
export function stationTexts(st: Station): Record<string, string> {
  const loc = ["l_english:", ` ${st.id}_TITLE:0 "${st.title.replace(/"/g, "'")}"`, ...st.songs.map((s) => ` ${s.name}:0 "${s.title.replace(/"/g, "'")}"`)].join("\n") + "\n";
  return {
    [stationFile(st.id, "asset")]: assetText(st),
    [stationFile(st.id, "txt")]: songsText(st),
    [guiFile(st.id)]: guiText(st.id),
    [gfxFile(st.id)]: gfxText(st.id),
    [stationLocFile(st.id)]: "﻿" + loc,
    [settingsFile(st.id)]: JSON.stringify(st),
  };
}
