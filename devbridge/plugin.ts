// Vite plugin: serves the core API over HTTP so the UI runs in a normal browser during
// development. The packaged app uses the Rust core through Tauri commands instead.
// It reads the game install (never writes there) and writes only inside the mod folder, through modfs.ts.
import type { Plugin } from "vite";
import { detectInstalls, isGameDir } from "./detect.ts";
import { readGameInfo } from "./gameinfo.ts";
import { buildMap, type ProvinceRaster } from "./map.ts";
import type { MapMeta } from "../shared/types.ts";
import { languages, loadLoc } from "./loc.ts";
import { searchLoc, type LocEntry } from "../shared/loc.ts";
import { createMod, listGameFiles, readFiles, readOtherMod, readGameFile, readGameBinary, writeExports, writeFiles } from "./modfs.ts";

const locCache = new Map<string, LocEntry[]>();
const cache = new Map<string, { meta: MapMeta; raster: ProvinceRaster }>();

function mapFor(game: string) {
  let m = cache.get(game);
  if (!m) {
    m = buildMap(game);
    cache.set(game, m);
  }
  return m;
}

export function devBridge(): Plugin {
  return {
    name: "kaiserwerk-dev-bridge",
    configureServer(server) {
      server.middlewares.use("/__kw", async (req, res) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const game = url.searchParams.get("game") ?? "";
        const json = (v: unknown) => {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify(v));
        };
        try {
          if (url.pathname === "/detect") {
            const remembered = url.searchParams.getAll("remembered");
            return json(detectInstalls(remembered));
          }
          if (url.pathname === "/validate") return json({ ok: isGameDir(game) });
          if (!isGameDir(game)) {
            res.statusCode = 400;
            return json({ error: `Not a Hearts of Iron IV folder: ${game}` });
          }
          if (req.method === "POST") {
            const chunks: Buffer[] = [];
            for await (const c of req) chunks.push(c as Buffer);
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
            if (url.pathname === "/mod-create") return json(createMod(game, body.name, body.tags ?? []));
            if (url.pathname === "/mod-read-files") return json(readFiles(game, body.modPath, body.prefix ?? ""));
            if (url.pathname === "/mod-read-other") return json(readOtherMod(body.modPath));
            if (url.pathname === "/mod-write-files") return json(writeFiles(game, body.modPath, body.files ?? [], body.deletes ?? []));
            if (url.pathname === "/export-files") return json(writeExports(game, body.files ?? []));
            if (url.pathname === "/game-read-file") return json(readGameFile(game, body.rel));
            if (url.pathname === "/game-read-binary") return json(readGameBinary(game, body.rel));
            if (url.pathname === "/game-list-files") return json(listGameFiles(game, body.relDir));
            if (url.pathname === "/loc-get") {
              const k = `${game}|${body.lang}`;
              if (!locCache.has(k)) locCache.set(k, loadLoc(game, body.lang));
              const want = new Set<string>(body.keys ?? []);
              const out: Record<string, string> = {};
              for (const e of locCache.get(k)!) if (want.has(e.key)) out[e.key] = e.value;
              return json(out);
            }
            if (url.pathname === "/loc-search") {
              const k = `${game}|${body.lang}`;
              if (!locCache.has(k)) locCache.set(k, loadLoc(game, body.lang));
              return json(searchLoc(locCache.get(k)!, body.query ?? "", Math.min(1000, body.limit ?? 200)));
            }
          }
          if (url.pathname === "/loc-languages") return json(languages(game));
          if (url.pathname === "/game-info") return json(readGameInfo(game));
          if (url.pathname === "/map-meta") return json(mapFor(game).meta);
          if (url.pathname === "/map-ids") {
            const { ids } = mapFor(game).raster;
            res.setHeader("content-type", "application/octet-stream");
            return res.end(Buffer.from(ids.buffer, ids.byteOffset, ids.byteLength));
          }
          res.statusCode = 404;
          json({ error: "unknown endpoint" });
        } catch (e) {
          res.statusCode = 500;
          json({ error: String(e) });
        }
      });
    },
  };
}
