#!/usr/bin/env python3
"""Screenshots of Hearthframe's Magelight pages outside the game, for checking how they look.

  python tools/preview_magelight.py [out_dir]      (needs: pip install playwright; a Chrome or `playwright install chromium`)

Opens assets/magelight/Hearthframe/views/gallery and views/hud at 1920 x 1080 over a dark game-like backdrop and stands
in for Hearthframe.dll: the English lines (Lang/english.json), the frames (src/Frames.h, assets/frame-previews) and a
folder of made-up pictures. Each window is shot in turn: gallery, viewer, Hang on Wall, Rename, Placed Pictures, the three
Settings tabs, the frame menu, Change Frame and the hanging bar. Nothing here ships with the mod.
"""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWS = ROOT / "assets" / "magelight" / "Hearthframe" / "views"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "build" / "preview"


def frames():
    text = (ROOT / "src" / "Frames.h").read_text(encoding="utf-8")
    shapes = [(m[0], float(m[1]), float(m[2]), int(m[3]), int(m[4]))
              for m in re.findall(r'\{ "(\w+)", ([\d.]+)f, ([\d.]+)f, (\d+), (\d+) \}', text)]
    block = text[text.index("kStyleNames[kFrameCount]"):]
    names = re.findall(r'^\s*"([^"]+)",', block[block.index("{"):block.index("};")], re.M)
    holes = {}
    for line in (ROOT / "assets" / "frame-previews" / "holes.txt").read_text().splitlines():
        p = line.split()
        if len(p) == 7:
            holes[p[0]] = [float(x) for x in p[1:]]
    out = []
    for name, cw, ch, first, count in shapes:
        styles = []
        for i in range(count):
            n = names[first + i]
            stem = name + "_" + "".join(w[:1].upper() + w[1:].lower() for w in re.findall(r"[A-Za-z]+|\d+", n))
            png = ROOT / "assets" / "frame-previews" / (stem + ".png")
            styles.append({"name": n, "pv": holes.get(stem), "png": png.as_uri() if png.exists() else ""})
        tex = (1024, round(1024 * ch / cw / 4) * 4) if cw >= ch else (round(1024 * cw / ch / 4) * 4, 1024)
        out.append({"name": name, "aspect": cw / ch, "tex": list(tex), "styles": styles})
    return out


MOCK = r"""
(() => {
  const LANG = __LANG__, SHAPES = __SHAPES__;
  // made-up pictures: painted on a canvas (landscapes, squares, portraits)
  function paint(w, h, seed) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
    const R = (n) => { seed = (seed * 9301 + 49297) % 233280; return (seed / 233280) * n; };
    const sky = g.createLinearGradient(0, 0, 0, h);
    const hue = R(360);
    sky.addColorStop(0, `hsl(${hue},45%,${35 + R(30)}%)`); sky.addColorStop(1, `hsl(${(hue + 40) % 360},55%,${60 + R(20)}%)`);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = `hsla(45,90%,85%,0.9)`; g.beginPath(); g.arc(R(w), h * (0.15 + R(0.3)), Math.min(w, h) * (0.05 + R(0.06)), 0, 7); g.fill();
    for (let l = 0; l < 4; l++) {
      g.fillStyle = `hsl(${(hue + 180 + l * 12) % 360},${25 + l * 8}%,${30 - l * 6}%)`;
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 12) g.lineTo(x, h * (0.45 + l * 0.12) + Math.sin(x / w * 6 + l * 2 + R(3)) * h * 0.06);
      g.lineTo(w, h); g.fill();
    }
    return c.toDataURL("image/jpeg", 0.85);
  }
  const SIZES = [[1920, 1080], [2560, 1440], [1080, 1080], [1200, 1600], [1600, 900], [800, 1000], [3840, 2160], [1024, 1024]];
  const NAMES = ["Whiterun at dawn", "ScreenShot381", "Breezehome hearth", "Lydia portrait", "Throat of the World", "Riften docks", "Solitude arch",
    "Blackreach glow", "Dragonsreach", "High Hrothgar", "Falkreath graves", "Markarth", "Windhelm snow", "Morthal fog", "Dawnstar", "Winterhold ruins",
    "ScreenShot402", "ScreenShot403", "Aela the Huntress", "Serana", "Sovngarde", "Apocrypha", "Raven Rock", "Lakeview Manor"];
  const items = NAMES.map((n, i) => { const [w, h] = SIZES[i % SIZES.length]; return { n: n + (i % 3 ? ".png" : ".jpg"), w, h }; });
  const shapeOf = (w, h) => { const a = w / h; let best = 0, d = 9; SHAPES.forEach((s, i) => { const e = Math.abs(Math.log(a / s.aspect)); if (e < d) { d = e; best = i; } }); return best + 1; };
  const thumbs = items.map((it, i) => { const s = 240 / Math.max(it.w, it.h); return paint(Math.round(it.w * s), Math.round(it.h * s), i * 7 + 3); });
  const row = (it, i, url) => [i, it.n, it.w, it.h, shapeOf(it.w, it.h), i === 5, i === 5 ? "Not a picture Windows can read" : "", i === 5 ? "" : url];
  const call = (n, o) => window[n] && window[n](JSON.stringify(o));
  const settings = { folder: "C:\\Users\\you\\Documents\\My Games\\Skyrim Special Edition\\Hearthframe\\Pictures", defaultFolder: "C:\\Users\\you\\Documents\\My Games\\Skyrim Special Edition\\Hearthframe\\Pictures",
    recursive: false, keyName: "F8", keyWarning: "", defaultKeyName: "F8", thumbSize: 200, uiScale: 100, fontSize: 18, defaultStyle: 7, resolution: 1024, placeReach: 2000,
    examineReach: 600, cleanUp: true, resizeWith: 0, notifications: true, showSize: false, showDistance: false, showFrameName: false, showPlacementHelp: true,
    showConfirmations: true, showPlacementWarnings: true, showErrors: true, placementInfo: true, iniPath: "G:\\Program Files\\Steam\\steamapps\\common\\Skyrim Special Edition SE\\Data\\SKSE\\Plugins\\Hearthframe.ini" };
  window.hfMock = (o) => {
    if (o.k === "view") setTimeout(() => call("hfFull", { gen: 1, i: o.i, url: paint(1600, Math.round(1600 * items[o.i].h / items[o.i].w), o.i * 7 + 3), w: 1600, h: 900, failed: false }), 30);
    else if (o.k === "previews") { const out = {}; out[o.shape] = {}; SHAPES[o.shape].styles.forEach((s, i) => { out[o.shape][i] = s.png; }); setTimeout(() => call("hfPreviews", out), 20); }
    else if (o.k === "settings") setTimeout(() => call("hfSettings", settings), 20);
    else if (o.k === "placed") setTimeout(() => call("hfPlaced", { loading: false, list: [
      { name: "Whiterun at dawn.jpg", frame: "Rustic Dark Oak", shape: "Landscape", aspect: 1.625, size: 100, place: "Breezehome", region: "Whiterun", interior: true, stray: false, url: thumbs[0] },
      { name: "Lydia portrait.png", frame: "Smoked Oak", shape: "Portrait", aspect: 0.704, size: 120, place: "Breezehome", region: "Whiterun", interior: true, stray: false, url: thumbs[3] },
      { name: "Breezehome hearth.png", frame: "Walnut", shape: "Square", aspect: 1.01, size: 90, place: "Lakeview Manor", region: "Falkreath Hold", interior: true, stray: false, url: thumbs[2] },
      { name: "Throat of the World.png", frame: "Noble Carved Oak", shape: "Landscape", aspect: 1.625, size: 150, place: "Riverwood", region: "Whiterun Hold", interior: false, stray: false, url: "", missing: true },
      { name: "", frame: "Rustic Birch", shape: "Landscape", aspect: 1.625, size: 100, place: "The Bannered Mare", region: "Whiterun", interior: true, stray: true },
    ] }), 30);
    else if (o.k === "key") setTimeout(() => call("hfKey", { name: "F7", warning: "" }), 10);
    else if (o.k === "rename") setTimeout(() => call("hfRename", { i: o.i, ok: false, error: "There's already a picture called Riften docks.png." }), 10);
  };
  window.hfPreviewBoot = (screen) => {
    call("hfLang", LANG);
    call("hfFrames", { shapes: SHAPES.map((s) => ({ name: s.name, aspect: s.aspect, tex: s.tex, styles: s.styles.map((x) => ({ name: x.name, pv: x.pv })) })) });
    call("hfState", { folder: settings.folder, onWalls: 4, scanning: false, notice: "", thumbSize: 200, uiScale: 100, fontSize: 18, folderTab: 0, key: 66, keyOn: true, hangStyle: 7, replace: false });
    call("hfOpen", { open: true, screen: screen || "gallery", replace: false });
    call("hfList", { gen: 1, scanning: false, items: items.map((it, i) => row(it, i, thumbs[i])) });
    call("hfFrame", { shape: 0, style: 7, styleName: "Rustic Dark Oak", shapeName: "Landscape", picture: "Whiterun at dawn.jpg", size: 100, canMove: true, url: thumbs[0], loading: false, missing: false, aspect: 1.625, changing: false });
  };
})();
"""

BACKDROP = """body::before { content: ""; position: fixed; inset: 0; z-index: -1;
  background: radial-gradient(ellipse at 30% 40%, #6b5a44 0%, #3d3226 35%, #1c1712 70%), #1c1712; }
body::after { content: ""; position: fixed; left: 0; right: 0; bottom: 0; height: 38%; z-index: -1;
  background: repeating-linear-gradient(90deg, #4a3b2b 0 140px, #3e3124 140px 142px); opacity: 0.55; }"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    lang = json.loads((ROOT / "Lang" / "english.json").read_text(encoding="utf-8"))
    mock = MOCK.replace("__LANG__", json.dumps(lang)).replace("__SHAPES__", json.dumps(frames()))
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome")
        except Exception:
            browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(mock)

        def shot(name):
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT / (name + ".png")))
            print("  ", name)

        def boot(screen="gallery"):
            page.goto((VIEWS / "gallery" / "index.html").as_uri())
            page.add_style_tag(content=BACKDROP)
            page.evaluate(f"hfPreviewBoot('{screen}')")
            page.wait_for_timeout(300)

        boot()
        shot("01-gallery")
        page.click(".card[data-i='1']", button="right")
        shot("02-context-menu")
        page.keyboard.press("Escape")
        page.click(".card[data-i='0']")
        page.wait_for_timeout(200)
        shot("03-viewer")
        page.click("[data-act='hangDialog']")
        page.wait_for_timeout(300)
        shot("04-hang")
        page.click("[data-act='hangShape'][data-v='1']")
        page.wait_for_timeout(300)
        shot("05-hang-square")
        page.click("[data-act='dlgClose']")
        page.click("[data-act='rename']")
        page.wait_for_timeout(100)
        page.click("[data-act='renameGo']")
        shot("06-rename-error")
        page.click("[data-act='dlgClose']")
        page.click("[data-act='back']")
        page.fill("#search", "breeze")
        shot("07-search")
        page.click("[data-act='clearSearch']")
        page.click("[data-act='tab'][data-v='3']")
        shot("08-portrait-tab")
        page.click("[data-act='placed']")
        page.wait_for_timeout(200)
        page.click("[data-act='delPlaced'][data-v='1']")
        shot("09-placed")
        page.click("[data-act='dlgClose']")
        page.click("[data-act='settings']")
        page.wait_for_timeout(200)
        page.hover(".setting[data-hlp='key']")
        shot("10-settings-gallery")
        page.click("[data-act='setTab'][data-v='1']")
        page.hover(".setting[data-hlp='resizeWith']")
        shot("11-settings-frames")
        page.click("[data-act='setTab'][data-v='2']")
        shot("12-settings-notifications")

        boot("frame")
        shot("13-frame-menu")
        page.click("[data-act='fStrip']")
        page.wait_for_timeout(300)
        shot("14-change-frame")

        page.goto((VIEWS / "hud" / "index.html").as_uri())
        page.add_style_tag(content=BACKDROP)
        words = {k: lang.get(v, v) for k, v in {"hanging": "hud.hanging", "size": "hud.size", "distance": "hud.distance", "hintHang": "hud.hint_hang",
                 "hintSize": "hud.hint_size", "hintFrame": "hud.hint_frame", "hintDistance": "hud.hint_distance", "hintCancel": "hud.hint_cancel",
                 "LMB": "key.LMB", "RMB": "key.RMB", "Shift": "key.Shift", "Wheel": "key.Wheel", "Esc": "key.Esc"}.items()}
        hud = {"frame": "Rustic Dark Oak", "shape": "Landscape", "size": 110, "dist": "+0.25", "resize": 0, "scale": 100, "font": 18, "t": words}
        page.evaluate(f"hfHud({json.dumps(json.dumps(hud))})")
        shot("15-hanging-bar")
        browser.close()
    if errors:
        print("page errors:")
        for e in errors:
            print("  ", e)
        sys.exit(1)
    print("saved in", OUT)


if __name__ == "__main__":
    main()
