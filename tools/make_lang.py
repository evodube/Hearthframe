#!/usr/bin/env python3
"""Keeps Hearthframe's translation files in step with the code.

  python tools/make_lang.py          fills in the frame names in src/Strings.inc (from src/Frames.h)
                                     and writes Lang/english.json (the template translators copy)
  python tools/make_lang.py --check  changes nothing; fails if either file is out of date (CI runs this)
  python tools/make_lang.py --report Lang/french.json
                                     lists what a translation is missing, has extra, or got wrong
                                     ({placeholders} that don't match the English line)
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STRINGS = ROOT / "src" / "Strings.inc"
FRAMES = ROOT / "src" / "Frames.h"
ENGLISH = ROOT / "Lang" / "english.json"
CMAKE = ROOT / "CMakeLists.txt"

LINE = re.compile(r'^\s*X\(\s*"((?:[^"\\]|\\.)*)"\s*,\s*"((?:[^"\\]|\\.)*)"\s*\)\s*$')
PLACEHOLDER = re.compile(r"\{([a-z_]+)\}")


def c_unescape(s: str) -> str:
    """C string literal body -> text (\\n, \\", \\\\, \\xHH bytes as UTF-8)."""
    out = bytearray()
    i = 0
    while i < len(s):
        c = s[i]
        if c == "\\" and i + 1 < len(s):
            n = s[i + 1]
            if n == "x":
                j = i + 2
                while j < len(s) and j < i + 4 and s[j] in "0123456789abcdefABCDEF":
                    j += 1
                out.append(int(s[i + 2:j], 16))
                i = j
                continue
            out += {"n": b"\n", "t": b"\t", '"': b'"', "\\": b"\\"}.get(n, n.encode())
            i += 2
            continue
        out += c.encode("utf-8")
        i += 1
    return out.decode("utf-8")


def c_escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


def frame_key(name: str) -> str:
    """Same rule as Lang.cpp FrameKey: "Painted Blue, Copper Trim" -> "frame.PaintedBlueCopperTrim"."""
    key, up = "frame.", True
    for ch in name:
        if ch.isalnum():
            key += ch.upper() if up else ch
            up = False
        else:
            up = True
    return key


def frame_lines() -> list[str]:
    text = FRAMES.read_text(encoding="utf-8")
    block = text[text.index("kStyleNames[kFrameCount]"):]
    block = block[block.index("{") + 1:block.index("};")]
    names = [c_unescape(m) for m in re.findall(r'"((?:[^"\\]|\\.)*)"', block)]
    lines, seen = [], set()
    for n in names:
        k = frame_key(n)
        if k not in seen:  # the same name in two shapes is one line
            seen.add(k)
            lines.append(f'X("{k}", "{c_escape(n)}")')
    return lines


def updated_strings() -> str:
    text = STRINGS.read_text(encoding="utf-8")
    begin, end = "// BEGIN FRAMES\n", "// END FRAMES"
    a, b = text.index(begin) + len(begin), text.index(end)
    return text[:a] + "\n".join(frame_lines()) + "\n" + text[b:]


def entries(strings_text: str) -> list[tuple[str, str]]:
    out, seen = [], set()
    for no, line in enumerate(strings_text.splitlines(), 1):
        if not line.strip().startswith("X("):
            continue
        m = LINE.match(line)
        if not m:
            sys.exit(f"src/Strings.inc line {no}: can't read this X(...) line")
        key = m.group(1)
        if key in seen:
            sys.exit(f"src/Strings.inc line {no}: key {key} is there twice")
        seen.add(key)
        out.append((key, c_unescape(m.group(2))))
    return out


def version() -> str:
    m = re.search(r"project\(\w+ VERSION ([0-9.]+)", CMAKE.read_text(encoding="utf-8"))
    return m.group(1) if m else "?"


def english_json(items: list[tuple[str, str]]) -> str:
    data = {
        "_language": "English",
        "_author": "evodube",
        "_hearthframe": version(),
        "_font": "",
    }
    data.update(items)
    return json.dumps(data, ensure_ascii=False, indent="\t") + "\n"


def report(path: Path, items: list[tuple[str, str]]) -> int:
    english = dict(items)
    try:
        raw = path.read_bytes()
        text = raw.decode("utf-16") if raw[:2] == b"\xff\xfe" else raw.decode("utf-8-sig")
        tr = json.loads(text)
    except Exception as e:  # noqa: BLE001
        print(f"{path.name}: can't read it: {e}")
        return 1
    problems = 0
    for key, text in english.items():
        t = tr.get(key)
        if not t:
            print(f"missing      {key}")
            continue
        want, got = set(PLACEHOLDER.findall(text)), set(PLACEHOLDER.findall(t))
        if got - want:
            print(f"unknown {{}}   {key}: {', '.join(sorted(got - want))} (the English line has {', '.join(sorted(want)) or 'none'})")
            problems += 1
    for key in tr:
        if not key.startswith("_") and key not in english:
            print(f"not used     {key}")
    done = sum(1 for k in english if tr.get(k))
    print(f"{path.name}: {done} of {len(english)} lines translated, {problems} problem(s)")
    return 1 if problems else 0


def main() -> int:
    args = sys.argv[1:]
    strings_text = updated_strings()
    items = entries(strings_text)
    if args[:1] == ["--report"] and len(args) == 2:
        return report(Path(args[1]), items)
    english = english_json(items)
    stale = []
    if STRINGS.read_text(encoding="utf-8") != strings_text:
        stale.append("src/Strings.inc")
    if not ENGLISH.exists() or ENGLISH.read_text(encoding="utf-8") != english:
        stale.append("Lang/english.json")
    if "--check" in args:
        if stale:
            print("Out of date: " + ", ".join(stale) + " - run python tools/make_lang.py and commit the result")
            return 1
        print(f"Translations up to date ({len(items)} lines)")
        return 0
    STRINGS.write_text(strings_text, encoding="utf-8", newline="\n")
    ENGLISH.parent.mkdir(exist_ok=True)
    ENGLISH.write_text(english, encoding="utf-8", newline="\n")
    print(f"Wrote Lang/english.json ({len(items)} lines)" + (f"; updated {', '.join(stale)}" if stale else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
