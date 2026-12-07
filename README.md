<p align="center">
  <img src="docs/assets/banner.png" alt="Kaiserwerk: mod studio for grand strategy" width="100%">
</p>

<p align="center">
  <a href="https://github.com/magicbf/Kaiserwerk/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/magicbf/Kaiserwerk?style=for-the-badge&color=C9A24A&labelColor=13243D"></a>
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-B3262E?style=for-the-badge&labelColor=13243D"></a>
  <img alt="Platform: Windows 10/11" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-6F9BD1?style=for-the-badge&labelColor=13243D">
  <img alt="Built with Tauri, Rust and React" src="https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-9FB0C6?style=for-the-badge&labelColor=13243D">
</p>

<p align="center"><b>A free, open-source mod studio for Hearts of Iron IV.</b><br>
Build countries, states, focus trees and technology with visual editors instead of hand-written script files.</p>

---

## Why Kaiserwerk

- **Your data, 1:1.** Every province, state, border, focus position and tech slot is read from *your* install, with your DLCs and mods. No bundled copy of the game that goes stale.
- **Adapts to any setup.** Finds Steam (every library, any drive), GOG, Microsoft Store / Game Pass and Paradox standalone installs, or lets you pick a folder. It reads the game version, owned DLCs, local mods and your active launcher playset.
- **Safe by design.** Your game folder is **read only**. Kaiserwerk never writes inside it. Mods are exported to `Documents\Paradox Interactive\Hearts of Iron IV\mod`.
- **Stays current.** Signed installers and a built-in updater that pulls new versions from GitHub Releases.
- **Free forever.** GPL-3.0, no accounts, no telemetry.

## Features

| | Module | What you can do |
| --- | --- | --- |
| ✅ | **Map and state editor** | Interactive map with exact provinces and states. Political, states, provinces, terrain, population, resources, strategic regions and continents. Search, labels and an inspector. |
| ✅ | **Countries and New country wizard** | Create a country step by step, or edit an existing one. |
| ✅ | **Localisation** | Edit names and text in every game language. |
| ✅ | **Focus tree editor** | Drag and arrange focuses, set prerequisites, mutual exclusions, costs and rewards on a canvas that resembles the game. |
| ✅ | **Technology editor and wizard** | Research slots, categories and tech tree editing, with a guided wizard for new techs. |
| ✅ | **Validator** | Catches broken references and mistakes before the game does. |
| ✅ | **Auto-updates** | Signed releases delivered through the app. |
| ✅ | **Characters and leaders** | Leaders, generals, admirals and advisors with traits, skills and portraits. Includes a portrait studio: build a face from parts with dice and locks, or paint your own photo into the game's style. |
| ✅ | **Ideas and national spirits** | Pick modifiers from a searchable list with plain names, then give the spirit to a country. |
| ✅ | **Events and decisions** | Click-built triggers, effects and options, with pictures and categories. No script syntax. |
| ✅ | **Custom images and icon generator** | Flags, focus icons, decision icons and event pictures from your own picture, or drawn in the game's style. |
| ✅ | **Music and custom radio** | Add MP3 or WAV songs (converted to OGG for you), name the station, add its picture, and get a working in-game station. Build a music-only mod or add a station to a bigger one. |
| ✅ | **Overview and export** | What your mod contains at a glance, whether it is in your playset, and one-click export to the game's mod folder. |
| ✅ | **Units and divisions** | Build division templates on a click grid with live combat width, manpower and equipment. Tweak unit stats, or make a new unit type from an existing one. |
| ✅ | **Technology bonuses** | Pick bonuses from a searchable list and per-unit-type stats, with no script text. |
| ✅ | **Share: zip and Steam Workshop** | One-click zip. A Workshop checklist, thumbnail maker, page text, and the files for a steamcmd upload. Kaiserwerk never uploads for you and never sees your Steam password. |
| ✅ | **3D models (still)** | Open a glb, gltf or obj, see it next to a game soldier, tank or battleship at true scale, and add it to your mod as a still model for props, buildings or a unit's look. No skeleton or animation yet. |
| ✅ | **Moving models (semi-automatic)** | Pick a game unit (soldier, tank, ship, plane…) as the donor. Your model is fitted onto its skeleton, weights are copied from the donor or assigned per part, and you can fix them with a weight heat map, brush, smoothing and a bone overlay while the donor's own animations play. Adds the rigged mesh and an entity that reuses the donor's animations. Not yet verified inside HOI4. |
| ✅ | **Equipment** | Copy a rifle, tank, plane or ship line from the game, change its numbers and raw materials, add better versions, and give it to one of your unit types. |
| ✅ | **Doctrines** | Grand doctrines (folder, tracks, a reward per finished track) and subdoctrines (a chain of rewards), copied from the game or built from scratch, with the same bonus rows as technologies. Uses the game's tracks. |
| ✅ | **Industrial organisations** | Start from a generic or country company, lay out its trait tree by clicking cells, and give traits equipment, production and company bonuses. Needs Arms Against Tyranny. |
| ✅ | **Map painter** | Paint terrain and land/sea per province, reshape provinces with a brush, draw rivers, lay railways, place supply hubs, add sea and land crossings and move provinces between states. Text files are written at once; brush strokes and rivers become provinces.bmp and rivers.bmp when you press Build. Not yet verified inside HOI4. |
| ✅ | **Start dates** | Your own entries on the choose-a-date screen, with picture, text, countries, who owns each state, who leads and which divisions stand where. Not yet verified inside HOI4. |
| ✅ | **Diplomacy and AI** | Factions, guarantees, treaties, puppets, wars already running and AI strategies on the start date, written into each country's history. Not yet verified inside HOI4. |
| ✅ | **Menus and sounds** | Replace any picture of the game's interface, add loading screens, change button sounds and set the main menu music. Not yet verified inside HOI4. |
| ✅ | **Ideologies** | New ideologies and sub-ideologies with colour, name and icon. Events, focuses and decisions list them in their menus. Not yet verified inside HOI4. |
| ✅ | **Scripted effects & triggers** | Build your own reusable effects and triggers with clicks and use them in every script builder. Not yet verified inside HOI4. |
| ✅ | **Game rules** | Change the game's own numbers (defines) with search, +10%, -10%, ×2 and Reset. Not yet verified inside HOI4. |
| ✅ | **Mod conflict check** | Compare your mod with other installed or Workshop mods, read only. Not yet verified inside HOI4. |
| ✅ | **Names & flags** | Cosmetic country names and flags per ideology. Not yet verified inside HOI4. |
| ✅ | **Map resources, buildings, victory points** | Painted in the map painter. Not yet verified inside HOI4. |
| ✅ | **Snapshots & compare** | Save the mod at any time, see what changed, restore single files. |
| ✅ | **Custom windows** | Drag-and-drop mock-up of your own windows with buttons that run effects. Not yet verified inside HOI4. |
| ✅ | **Events by date** | Events can fire on a chosen date or for a chosen country, with a live preview of the pop-up. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-map-political.png" alt="Political map"><br><sub><b>Political map</b> of your install</sub></td>
    <td width="50%"><img src="docs/screenshots/06-state-editor.png" alt="State editor"><br><sub><b>State editor</b></sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/08-focus-tree.png" alt="Focus tree editor"><br><sub><b>Focus tree editor</b></sub></td>
    <td><img src="docs/screenshots/09-technology.png" alt="Technology editor"><br><sub><b>Technology editor</b></sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/07-new-country.png" alt="New country wizard"><br><sub><b>New country wizard</b></sub></td>
    <td><img src="docs/screenshots/10-validator.png" alt="Validator"><br><sub><b>Validator</b></sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/02-states-brandenburg.png" alt="States view"><br><sub><b>States</b> with population and resources</sub></td>
    <td><img src="docs/screenshots/05-game-dlcs.png" alt="Game and DLCs"><br><sub><b>Game and DLCs</b> detected automatically</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/15-portrait-studio.png" alt="Portrait studio"><br><sub><b>Portrait studio</b></sub></td>
    <td><img src="docs/screenshots/19-radio.png" alt="Radio builder"><br><sub><b>Radio builder</b></sub></td>
  </tr>
</table>

## Install

1. Download the **`Kaiserwerk_<version>_x64-setup.exe`** installer from the [latest release](https://github.com/magicbf/Kaiserwerk/releases/latest).
2. Run the installer. Windows 10 or 11, 64-bit.
3. Start Kaiserwerk. It finds Hearts of Iron IV on its own; if not, point it at the game folder.
4. Future updates arrive inside the app.

> Windows SmartScreen may warn on first run while the app is new. Choose **More info, Run anyway**.

## Build from source

Needs Node 20+. The desktop app also needs Rust (stable, MSVC) and the Visual Studio C++ Build Tools.

```powershell
npm install
npm run dev          # UI in the browser at http://localhost:1420 (uses the dev bridge)
npm run tauri dev    # desktop app
npm test             # parser tests + a read-only smoke test against your install
```

`KW_GAME_DIR` forces a specific game folder. `node scripts/screenshot.mjs` captures UI screenshots with Microsoft Edge while `npm run dev` is running.

| Folder | What |
| --- | --- |
| `src/` | React UI (shell, modules, WebGL map renderer) |
| `shared/` | Types and the Paradox script parser shared by the UI and the dev bridge |
| `src-tauri/` | Rust core: install locator, game info, map builder, write-safety guard |
| `devbridge/` | Dev-only Vite plugin that serves the same read-only data so the UI runs in a browser |
| `branding/` | Imperial Blue brand kit |

## License

Kaiserwerk is free software under the [GNU General Public License v3.0](LICENSE).

*Hearts of Iron IV is a trademark of Paradox Interactive. Kaiserwerk is an unofficial fan tool and ships no game files.*

## Portable edition
Every release also has `Kaiserwerk-vX.Y.Z-portable.zip`: unzip anywhere and run `Kaiserwerk.exe`, no installer needed.
