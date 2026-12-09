# Hearthframe

An SKSE plugin for **Skyrim Special Edition** that adds an in-game picture gallery reading straight from a folder on your PC, and lets you hang any of those pictures on the walls of Skyrim in wooden, marble and painted frames.

Press **F8**, browse your screenshots or artwork, pick one, and hang it in your house, inn room or camp.

---

## Requirements

| Requirement | Notes |
|---|---|
| Skyrim Special Edition / Anniversary Edition | **1.5.97** and **1.6.317 or newer** (Steam), **1.6.659 / 1.6.1179** (GOG). One DLL covers all of them. VR is not supported. |
| [SKSE64](https://skse.silverlock.org/) | The build for your game version (tested with SKSE 2.0.20 on 1.5.97) |
| [Address Library for SKSE Plugins](https://www.nexusmods.com/skyrimspecialedition/mods/32444) | The **SE** file for 1.5.97, the **AE** file for 1.6.x (Steam or GOG) |
| Windows 10 / 11 | Picture decoding uses the built-in Windows Imaging Component |

No other mods are needed: no SkyUI, MCM or other masters beyond `Skyrim.esm`. The plugin is **ESL-flagged**.

Optional: **[Magelight UI](https://www.nexusmods.com/skyrimspecialedition/mods/193303)** (1.5.0 or newer). With it, every
Hearthframe window is a Magelight page in the Dear Diary look (see "The Magelight windows" below). Without it, the classic
windows open, as before.

---

## Features

### Gallery
- Opens with **F8** (changeable in game) anywhere in the world
- Reads **PNG, JPG, JPEG, BMP and TGA** from a folder of your choice
  (default `Documents\My Games\Skyrim Special Edition\Hearthframe\Pictures`)
- **Refresh** picks up new pictures without restarting; optional **Include subfolders**
- **Folder tabs**: All / Landscape / Square / Portrait, with counts
- **Search** by name
- Picture-shaped cards, **thumbnail size slider** (remembered)
- Full-size **viewer** with Previous / Next
- **Rename** pictures from the gallery (renames the file; hung copies follow the rename)
- **Open folder** button that opens the picture folder in Explorer
- Fast loading: background decoding at a reduced size, a disk thumbnail cache, visible pictures first
- Scalable interface (Ctrl + mouse wheel) that stays sharp from 1080p to 4K, with an always-visible scroll bar

### Hanging pictures
- **59 frames**: 29 landscape, 20 square and 10 portrait (rustic woods, noble carved woods, marble, painted)
- The frame shape is picked automatically from the picture's proportions
- A live preview follows your aim and sits flat against the wall
- Size **30% to 300%**, frame style and distance from the wall can all be adjusted while placing
- Pictures are converted to DDS (BC1 with mipmaps) at **512 to 4096** px on the long side
- Hung pictures are stored in the SKSE co-save and persist with your save game

**Controls while hanging**

| Action | Keys |
|---|---|
| Hang | Left-click |
| Size | Mouse wheel or Left / Right (hold to repeat) |
| Frame style | Shift + wheel or Shift + Left / Right |
| Distance from wall | Up / Down (hold; Shift for big steps) |
| Cancel | Right-click or Esc |

*Settings → Frames & hanging → Resize with* chooses **Wheel + arrows**, **Arrows only** (the wheel zooms the camera as usual) or **Wheel only**.

### Managing hung pictures
- **Activate** a hung picture (or press F8 while looking at it) for its frame menu:
  **Change picture**, **Change frame** (same shape, picture kept), **Move**, **Closer / Further**, **Take down**
- **Placed Pictures** window (click *On walls* in the gallery header): a grid of every hung picture with its name and
  location (interior / exterior); delete any of them, even in cells that aren't loaded
- Finds and removes **stray frames** with no record (left over from crashes or older versions)
- Optional cleanup of picture textures that no save uses any more

### Risa's All In One Menu
- When [Risa's All In One Menu](https://risas-all-in-one-menu.pages.dev/) is installed, Hearthframe adds a
  **Hearthframe** button to its launcher. Risa can then manage the gallery key (or give it a new one);
  excluding Hearthframe in Risa gives the key back. Without Risa nothing changes, and Risa is not a requirement.

### Hearthhub
- When [Hearthhub](https://github.com/evodube/hearthhub) is installed, the gallery joins its launcher (one key for all of
  evodube's menus) and the gallery key is switched off; picking Hearthframe there does what the key did (looking at a
  hung picture: its menu, otherwise the gallery). Unticking Hearthframe in Hearthhub's settings gives the key back.
  Without Hearthhub nothing changes.

### The Magelight windows
- With [Magelight UI](https://www.nexusmods.com/skyrimspecialedition/mods/193303) installed, the gallery, the picture viewer,
  Hang on Wall, Rename, Placed Pictures, Settings, the frame menu, Change Frame and the bar at the bottom while hanging are
  HTML pages Magelight draws (`Data\Magelight\Hearthframe\views\gallery` and `views\hud`), in the **Dear Diary** look of
  uranreactor's Dear Diary Dark Mode SkyUI replacer: near-black pages in a thin bronze frame, warm text in Barlow Condensed,
  the chosen thing in dark red.
- Everything the classic windows do, the pages do: search, folder tabs, thumbnail size, interface and text size
  (Ctrl + mouse wheel), right-click to rename, Previous / Next with the arrow keys, the frame pictures in Hang on Wall and
  Change Frame, the settings and their descriptions. Esc puts away what's on top (a dialog, the viewer, the search),
  then closes; the gallery key closes too.
- The world keeps going while a window is up (a frame being changed or moved shows it), as with the classic windows.
- `bMagelight=0` in `Hearthframe.ini` brings back the classic windows with Magelight installed. They also open when
  Magelight draws with its CPU renderer (it can't show pictures then).

### Settings
- In-game **Settings** window with Save / Cancel; changes apply immediately and are written to `Hearthframe.ini`
- Gallery key picker (ignores Tab / Alt / Ctrl / Shift / Win / Enter, cancels on Alt+Tab, warns about keys the game already uses)
- Per-type **notification** switches and an on-screen placement info line

### Translations
- Every text Hearthframe shows comes from a language file: `Data/SKSE/Plugins/Hearthframe/Lang/<language>.json`,
  picked by the game's own language (`sLanguage` in Skyrim.ini) or forced with `sLanguage` in `Hearthframe.ini`.
  English is built in; anything a translation leaves out stays English.
- A translation is one JSON file - no DLL patching. See [`Lang/TRANSLATING.txt`](Lang/TRANSLATING.txt).
- Latin, Greek and Cyrillic work out of the box; Chinese, Japanese and Korean translations ship their own font (`_font`).

---

## Installation

1. Install SKSE64 and Address Library.
2. Install the Hearthframe archive with your mod manager and enable **`Hearthframe.esp`**.
3. Put pictures in `Documents\My Games\Skyrim Special Edition\Hearthframe\Pictures` (created on first run),
   or choose another folder in **Settings**.

**Mod Organizer 2:** the textures made for hung pictures are written to `Data\textures\Hearthframe\Placed`, which MO2
puts in *overwrite*. That is expected. Keep them there or move them into their own mod.

**Uninstalling:** take your pictures down first (the Placed Pictures window makes this quick), save, then remove the mod.

**ENB:** a faint shimmer around frames comes from ENB's ambient occlusion. Enabling AO **Complex Filter** fixes it.

### Installed files

```
Data/
├── Hearthframe.esp                     59 frame activators (ESL)
├── Meshes/Hearthframe/*.nif            frame meshes (Landscape_*, Square_*, Portrait_*)
├── Textures/ax/paintings/*.dds         frame textures
└── SKSE/Plugins/
    ├── Hearthframe.dll
    ├── Hearthframe.ini
    └── Hearthframe/
        ├── Fonts/                      Cinzel and Inter (+ OFL licenses)
        ├── FramePreviews/              frame pictures for the frame pickers
        ├── Lang/                       english.json (translation template) + TRANSLATING.txt
        ├── LICENSE.txt                 GNU GPL v3
        └── README.txt                  copyright, license and source link
Data/Magelight/Hearthframe/             the Magelight UI pages (used only when Magelight UI is installed)
├── views/gallery/                      every window: index.html, gallery.css, gallery.js
├── views/hud/                          the bar while hanging
├── fonts/                              Barlow Condensed (+ OFL license)
└── img/cursor.png                      the game's arrow
```

Created at run time:

| Path | Contents |
|---|---|
| `Documents\My Games\Skyrim Special Edition\Hearthframe\Pictures` | default picture folder |
| `Documents\My Games\Skyrim Special Edition\Hearthframe\ThumbCache` | thumbnail cache (safe to delete) |
| `Data\textures\Hearthframe\Placed` | DDS textures of hung pictures |
| `Documents\My Games\Skyrim Special Edition\SKSE\Hearthframe.log` (+ `.1`, `.2`) | logs of the last three runs |

---

## Configuration

Everything can be changed in game, but [`Hearthframe.ini`](Hearthframe.ini) is documented line by line:

| Section | Keys |
|---|---|
| `[General]` | `sFolder`, `iToggleKey`, `bRecursive`, `iThumbnailSize`, `iGalleryFolder`, `fFontSize`, `fUIScale`, `fMouseSpeed`, `bMagelight`, `sLanguage` |
| `[Frames]` | `iPictureResolution`, `iDefaultFrameStyle`, `fPlaceReach`, `fExamineReach`, `bCleanUpTextures`, `iResizeWith` |
| `[Notifications]` | `bNotifications`, `bShowSize`, `bShowDistance`, `bShowFrameName`, `bShowPlacementHelp`, `bShowConfirmations`, `bShowPlacementWarnings`, `bShowErrors`, `bShowPlacementInfo` |
| `[Debug]` | `bHookPresent`, `bInputSink` (troubleshooting switches) |

---

## Building

The plugin is built by **GitHub Actions** ([`.github/workflows/build.yml`](.github/workflows/build.yml)) on every push to `main`.
The built `Data/` folder (dll, ini, esp) is committed to the **`dist`** branch, and the `.pdb` is uploaded as an artifact.

To build locally on Windows:

```powershell
git clone --recursive https://github.com/evodube/Hearthframe
cd Hearthframe
cmake -S . -B build -G "Visual Studio 17 2022" -A x64 `
  -DCMAKE_TOOLCHAIN_FILE="$env:VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake" `
  -DVCPKG_TARGET_TRIPLET=x64-windows-static-md
cmake --build build --config Release
```

- Visual Studio 2022, CMake 3.24+, [vcpkg](https://github.com/microsoft/vcpkg)
- [CommonLibSSE-NG](https://github.com/alandtse/CommonLibVR/tree/ng) (the maintained `ng` branch, C++23) as a git submodule in `extern/`
- vcpkg packages (see [`vcpkg.json`](vcpkg.json)): fmt, spdlog, rapidcsv, directxtk, xbyak, nlohmann-json, imgui 1.90 (dx11), stb

The frame meshes and textures are **not** in this repository. They ship in the release archive only.

### Layout

| Path | What it is |
|---|---|
| `src/main.cpp` | SKSE entry point, logging, Present hook install |
| `src/Gallery.cpp` | Gallery window, input, picture loading and thumbnail cache, settings |
| `src/Ui.cpp`, `src/Theme.cpp` | ImGui screens and the parchment / wood look (the classic windows) |
| `src/Web.cpp`, `src/magelight/` | Optional Magelight UI host: its pages, UI mode, pictures handed to them (`MagelightUI_API.h`, MIT); `src/Gallery.cpp` decides what they show |
| `assets/magelight/Hearthframe/` | The Magelight pages (gallery and hanging bar) in the Dear Diary look |
| `tools/preview_magelight.py` | Screenshots of the Magelight pages outside the game (Playwright), with made-up pictures |
| `src/Wall.cpp` | Hanging frames: placement, frame menu, co-save, cleanup |
| `src/Dds.cpp` | Picture → DDS (BC1 + mipmaps) conversion |
| `src/Lang.cpp`, `src/Strings.inc` | Translations: the built-in English text (`Strings.inc`) and the language file loader |
| `src/Risa.cpp` | Optional Risa's All In One Menu launcher integration (`extern/risa/RisaMenuIntegrationAPI.h`, by Risa, included with permission) |
| `src/Hub.cpp` | Optional Hearthhub launcher integration (`extern/hearthhub/HearthhubAPI.h`) |
| `src/Frames.h` | Frame list (generated) |
| `tools/catalog.py` | Frame catalog: source mesh → shape and style name |
| `tools/make_esp.py` | Generates `Hearthframe.esp` and `src/Frames.h` from the catalog (`python tools/make_esp.py tools/frames.json`) |
| `tools/make_lang.py` | Writes `Lang/english.json` from `src/Strings.inc` (CI checks it's current); `--report <file>` checks a translation |
| `Lang/` | `english.json` translation template and `TRANSLATING.txt` |
| `tools/frames.json` | Measured object bounds for each frame |
| `tools/nif/` | NIF helpers used to convert the frame meshes to SSE format |

---

## Credits

- **Artisanix** for the painting frame meshes and textures
- [Dear ImGui](https://github.com/ocornut/imgui) (MIT) for the interface
- [stb](https://github.com/nothings/stb) for image loading and DXT compression
- [CommonLibSSE-NG](https://github.com/alandtse/CommonLibVR/tree/ng) and the [SKSE](https://skse.silverlock.org/) team
- Risa for the All In One Menu integration header
- [Cinzel](https://github.com/NDISCOVER/Cinzel), [Inter](https://github.com/rsms/inter) and [Barlow Condensed](https://github.com/jpt/barlow) fonts (SIL Open Font License 1.1)
- [Magelight UI](https://www.nexusmods.com/skyrimspecialedition/mods/193303) by Severause (its API header, MIT)
- The Dear Diary look after uranreactor's Dear Diary Dark Mode SkyUI replacer

---

## License

Copyright (C) 2026 evodube

Hearthframe is free software: you can redistribute it and/or modify it under the terms of the
[GNU General Public License](LICENSE.txt) as published by the Free Software Foundation, either version 3 of the License,
or (at your option) any later version. It is distributed in the hope that it will be useful, but **without any warranty**;
without even the implied warranty of merchantability or fitness for a particular purpose. See [LICENSE.txt](LICENSE.txt).

Hearthframe statically links [CommonLibSSE-NG](https://github.com/alandtse/CommonLibVR/tree/ng), which is licensed
GPL-3.0-or-later (with its Modding and Linking Exceptions), so the plugin is GPL-3.0-or-later as well.
Dear ImGui and stb are MIT; the fonts are OFL 1.1. The frame meshes and textures (Artisanix) are art assets shipped
alongside the plugin and are not covered by the GPL.

The release archive contains `LICENSE.txt` and `README.txt` in `Data/SKSE/Plugins/Hearthframe/`.
