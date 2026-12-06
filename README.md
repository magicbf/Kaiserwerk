# Kaiserwerk

A free, open-source mod studio for Hearts of Iron IV on Windows 10/11. Kaiserwerk reads your own
game install, DLCs and playset, and lets you build mods with visual editors instead of script files.

**Your game folder is read only.** Kaiserwerk never writes inside the install. Mods are written to
`Documents\Paradox Interactive\Hearts of Iron IV\mod` when you export.

## Status

Early development. Working now:

- Finds the game automatically: Steam (every library on any drive), GOG, Microsoft Store / Game Pass,
  Paradox standalone, or a folder you pick.
- Reads version, owned DLCs, local mods and the active launcher playset.
- Interactive map with the exact provinces and states from your install: political, states,
  provinces, terrain, population, resources, strategic regions and continents, with country and
  state labels, search, and an inspector for provinces, states and countries.

## Stack

Tauri 2 (Rust core) + React/TypeScript. See the technical plan for the full design.

| Folder | What |
| --- | --- |
| `src/` | React UI (shell, modules, WebGL map renderer) |
| `shared/` | Types and the Paradox script parser shared by the UI and the dev bridge |
| `src-tauri/` | Rust core: install locator, game info, map builder, write-safety guard |
| `devbridge/` | Dev-only Vite plugin that serves the same read-only data so the UI runs in a browser |
| `branding/` | Imperial Blue brand kit |

## Develop

Needs Node 20+. The desktop app also needs Rust (stable, MSVC) and the Visual Studio C++ Build Tools.

```powershell
npm install
npm run dev          # UI in the browser at http://localhost:1420 (uses the dev bridge)
npm run tauri dev    # desktop app
npm test             # parser tests + a read-only smoke test against your install
```

`KW_GAME_DIR` forces a specific game folder. `node scripts/screenshot.mjs` captures UI screenshots
with Microsoft Edge while `npm run dev` is running.

## License

Kaiserwerk is free software under the GNU General Public License v3.0 (see [LICENSE](LICENSE)). Hearts of Iron IV is a trademark of Paradox Interactive; Kaiserwerk is an unofficial fan tool and ships no game files.
