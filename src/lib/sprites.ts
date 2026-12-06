// The game's pictures for the UI: look a sprite name up in the interface .gfx files, read its DDS (or a
// mod's own picture) and hand back a data URL. Everything is read only; results are cached for the session.
import { useEffect, useRef, useState } from "react";
import { decodeDds, parseSprites } from "../../shared/dds";
import { api } from "./api";
import { modFilesUnder, useProject } from "./project";
import { useApp } from "./store";

type Def = { texture: string; frames: number };
const defCache = new Map<string, Promise<Map<string, Def>>>();
const urlCache = new Map<string, Promise<string | null>>();
const MAX_PARALLEL = 6;

/** Sprite name -> texture for one interface file of the game. */
function gameDefs(game: string, rel: string): Promise<Map<string, Def>> {
  const k = `${game}|${rel}`;
  let p = defCache.get(k);
  if (!p) {
    p = api.gameReadFile(game, rel).then(parseSprites, () => new Map<string, Def>());
    defCache.set(k, p);
  }
  return p;
}

export function toDataUrl(img: { width: number; height: number; rgba: Uint8ClampedArray }): string {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(img.rgba as unknown as Uint8ClampedArray<ArrayBuffer>, img.width, img.height), 0, 0);
  return c.toDataURL("image/png");
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function imageFromBytes(bytes: Uint8Array, rel: string): Promise<string | null> {
  if (/\.dds$/i.test(rel)) return toDataUrl(decodeDds(bytes));
  if (/\.png$/i.test(rel)) return `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;
  return null; // .tga from the game is not read yet
}

export interface SpriteSource {
  game: string;
  /** a mod's file (base64) when it has one at this path */
  modFile: (rel: string) => string | null;
  /** the mod's interface/*.gfx sprite definitions */
  modDefs: Map<string, Def>;
}

/** Load one sprite by name. The mod's definition wins over the game's. */
export function loadSprite(src: SpriteSource, name: string, gfxFiles: string[]): Promise<string | null> {
  const key = `${src.game}|${name}|${src.modDefs.get(name)?.texture ?? ""}|${src.modFile(src.modDefs.get(name)?.texture ?? "") ? "m" : "g"}`;
  let p = urlCache.get(key);
  if (!p) {
    p = (async () => {
      let def = src.modDefs.get(name);
      for (const f of gfxFiles) {
        if (def) break;
        def = (await gameDefs(src.game, f)).get(name);
      }
      if (!def) return null;
      const mine = src.modFile(def.texture);
      const bytes = mine ? b64ToBytes(mine) : await api.gameReadBinary(src.game, def.texture);
      return imageFromBytes(bytes, def.texture);
    })().catch(() => null);
    urlCache.set(key, p);
  }
  return p;
}

/** Pictures for many sprite names at once; fills in as they load. */
export function useSprites(names: string[], gfxFiles: string[] = ["interface/goals.gfx"]): Map<string, string> {
  const { settings } = useApp();
  const game = settings.gamePath;
  const p = useProject();
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const token = useRef(0);
  const wanted = names.join("\n");
  const rev = p.revision;

  useEffect(() => {
    if (!game) return;
    const me = ++token.current;
    const modDefs = new Map<string, Def>();
    for (const [, text] of modFilesUnder(p, "interface/")) for (const [k, v] of parseSprites(text)) modDefs.set(k, v);
    const src: SpriteSource = { game, modDefs, modFile: (rel) => (rel ? p.current(rel) : null) };
    const list = [...new Set(wanted.split("\n").filter(Boolean))];
    const next = new Map<string, string>();
    let i = 0;
    let pending = 0;
    let flush = 0;
    const push = () => {
      if (me !== token.current) return;
      clearTimeout(flush);
      flush = window.setTimeout(() => me === token.current && setUrls(new Map(next)), 60);
    };
    const pump = () => {
      while (pending < MAX_PARALLEL && i < list.length) {
        const name = list[i++];
        pending++;
        loadSprite(src, name, gfxFiles).then((u) => {
          pending--;
          if (u) {
            next.set(name, u);
            push();
          }
          pump();
        });
      }
    };
    pump();
    return () => clearTimeout(flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, wanted, rev, gfxFiles.join(",")]);

  return urls;
}
