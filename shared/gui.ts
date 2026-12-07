// Look and sound of the game: replaced pictures, loading screens, sound effects and the main menu theme.
// The model is kept in the mod (kaiserwerk/gui.json); the game's own files are generated from it.
export const GUI_FILE = "kaiserwerk/gui.json";
// "zz" so these sprite definitions load after the game's own and win
export const OVERRIDE_GFX = "interface/zz_kaiserwerk_overrides.gfx";
export const LOADING_GFX = "interface/kaiserwerk_loadingscreens.gfx";
export const SOUND_ASSET = "sound/kaiserwerk_sounds.asset";
export const MENU_ASSET = "music/kaiserwerk_menu.asset";
export const MENU_STATION = "music/kaiserwerk_menu_music.txt";
export const GUI_LOC = "localisation/english/replace/kaiserwerk_gui_l_english.yml";

export interface PictureOverride {
  /** the game's sprite name being replaced */
  sprite: string;
  /** the game's gfx file it comes from (for the preview) */
  from: string;
  width: number;
  height: number;
  frames: number;
  /** id used in the file name */
  id: string;
}
export interface LoadingScreen { id: string; tip: string }
export interface SoundEffect {
  id: string;
  /** file name inside sound/ */
  file: string;
  volume: number;
  /** the game's sound effect this replaces, or empty to add a new one */
  replaces: string;
}
export interface MenuTheme { file: string; title: string; volume: number }
export interface GuiProject {
  pictures: PictureOverride[];
  loading: LoadingScreen[];
  sounds: SoundEffect[];
  menu: MenuTheme | null;
}
export const emptyGui = (): GuiProject => ({ pictures: [], loading: [], sounds: [], menu: null });
export function parseGui(src: string | null): GuiProject {
  if (!src) return emptyGui();
  try {
    const j = JSON.parse(src) as Partial<GuiProject>;
    return { pictures: j.pictures ?? [], loading: j.loading ?? [], sounds: j.sounds ?? [], menu: j.menu ?? null };
  } catch {
    return emptyGui();
  }
}

export const overrideTexture = (id: string) => `gfx/interface/kaiserwerk/overrides/${id}.dds`;
export const loadingTexture = (id: string) => `gfx/loadingscreens/kw_${id}.dds`;
export const loadingSprite = (id: string) => `GFX_load_kw_${id}`;
export const soundPath = (file: string) => `sound/${file}`;
export const menuPath = (file: string) => `music/${file}`;
export const tipKey = (id: string) => `KW_LOADING_TIP_${id.toUpperCase()}`;
export const LOADING_SIZE = { width: 1920, height: 1080 };

export function overridesGfx(list: PictureOverride[]): string {
  if (!list.length) return "";
  const body = list.map((p) => `\tspriteType = {\n\t\tname = "${p.sprite}"\n\t\ttexturefile = "${overrideTexture(p.id)}"${p.frames > 1 ? `\n\t\tnoOfFrames = ${p.frames}` : ""}\n\t}`);
  return `# Written by Kaiserwerk. Each entry replaces the game's picture of the same name.\nspriteTypes = {\n${body.join("\n")}\n}\n`;
}
export function loadingGfx(list: LoadingScreen[]): string {
  if (!list.length) return "";
  return `spriteTypes = {\n${list.map((l) => `\tspriteType = {\n\t\tname = "${loadingSprite(l.id)}"\n\t\ttexturefile = "${loadingTexture(l.id)}"\n\t}`).join("\n")}\n}\n`;
}
export function soundAsset(list: SoundEffect[]): string {
  if (!list.length) return "";
  const parts: string[] = [];
  for (const s of list) {
    const name = s.replaces || `kw_${s.id}`;
    parts.push(`sound = {\n\tname = "kw_${s.id}_sound"\n\tfile = "${s.file}"\n\tvolume = ${s.volume}\n}`);
    parts.push(`soundeffect = {\n\tname = "${name}"\n\tsounds = {\n\t\tsound = "kw_${s.id}_sound"\n\t}\n\tvolume = ${s.volume}\n}`);
  }
  return `# Written by Kaiserwerk.\n${parts.join("\n\n")}\n`;
}
export function menuFiles(m: MenuTheme | null): { asset: string; station: string } | null {
  if (!m) return null;
  return {
    asset: `music = {\n\tname = "kw_main_menu_theme"\n\tfile = "${menuPath(m.file)}"\n\tvolume = ${m.volume}\n}\n`,
    station: `music_station = "mainmenu"\n\nmusic = {\n\tsong = "kw_main_menu_theme"\n\tchance = {\n\t\tfactor = 1000\n\t}\n}\n`,
  };
}

/** Every file the model generates, so removed entries can be deleted from the mod. */
export function guiFiles(g: GuiProject, loc: string): Record<string, string | null> {
  const m = menuFiles(g.menu);
  return {
    [GUI_FILE]: JSON.stringify(g),
    [OVERRIDE_GFX]: g.pictures.length ? overridesGfx(g.pictures) : null,
    [LOADING_GFX]: g.loading.length ? loadingGfx(g.loading) : null,
    [SOUND_ASSET]: g.sounds.length ? soundAsset(g.sounds) : null,
    [MENU_ASSET]: m?.asset ?? null,
    [MENU_STATION]: m?.station ?? null,
    [GUI_LOC]: loc,
  };
}
