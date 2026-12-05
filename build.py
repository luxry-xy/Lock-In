#!/usr/bin/env python3
"""Build Lock In for each browser.

    python3 build.py            # builds every browser into dist/
    python3 build.py firefox    # builds just one

Each build is the shared code in src/ plus that browser's manifest from manifests/.
Output: dist/<browser>/ (load it unpacked) and dist/lock-in-<browser>.zip.
"""
import json, shutil, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC, MANIFESTS, DIST = ROOT / "src", ROOT / "manifests", ROOT / "dist"

# browser → which manifest it uses
TARGETS = {
    "chrome":  "chrome.json",   # also Arc, Vivaldi, other Chromium browsers
    "brave":   "chrome.json",
    "edge":    "chrome.json",
    "opera":   "opera.json",    # also Opera GX
    "firefox": "firefox.json",
}
SKIP = {".DS_Store"}

def build(name):
    manifest = json.loads((MANIFESTS / TARGETS[name]).read_text(encoding="utf-8"))
    out = DIST / name
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(SRC, out, ignore=lambda d, files: [f for f in files if f in SKIP])
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    zpath = DIST / f"lock-in-{name}.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(out.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(out))   # manifest.json at the zip root (what stores expect)
    print(f"  {name:8} → dist/{name}/  and  dist/{zpath.name}  (v{manifest['version']})")

if __name__ == "__main__":
    wanted = sys.argv[1:] or list(TARGETS)
    bad = [w for w in wanted if w not in TARGETS]
    if bad:
        sys.exit(f"Unknown browser: {', '.join(bad)}. Choose from: {', '.join(TARGETS)}")
    DIST.mkdir(exist_ok=True)
    print("Building Lock In:")
    for w in wanted:
        build(w)
    # the website's guides use the same setting pictures as the extension
    shutil.copy(SRC / "settings-art.js", ROOT / "docs" / "settings-art.js")
