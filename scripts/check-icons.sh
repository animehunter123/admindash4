

#!/usr/bin/env bash
# Checks that every icon the code references exists as a <symbol> in
# the vendored sprite (frontend/static/icons.svg). Fails (non-zero
# exit) if any referenced icon is missing, so a sprite regression
# like v3.5 §2 (pin + kanban blank — the manifest expansion dropped
# them) can never silently return.
#
# What it covers:
#   * every icon("…") call in backend/src (including the conditional
#     icon(if … { "pin" } else { "pin-off" }) forms in board.rs)
#   * every name in frontend/src/icons.ts (the icon picker — a name
#     there must also be in the manifest, or the next sprite rebuild
#     drops it again)
#   * every literal /static/icons.svg#<name> use in frontend/src
#   * the mapped Lucide values in both CopyPasta's CP_ICON_MAP and
#     backend ms() helper (v0.0.18 — the old Material Symbols names)
#   * every name in frontend/static/icons/manifest.txt must be in the
#     sprite (a manifest entry with no downloaded file is a missing
#     icon, not a silent skip)
#   * (v0.0.36) every manifest name must also have a valid
#     frontend/static/icons/<name>.svg FILE: the sprite is what the
#     app serves, but the files are what the sprite is rebuilt from.
#     A fresh checkout has the sprite but no icon files (they are
#     fetched, not committed), so a sprite-only check passed on a
#     tree that could not rebuild anything — dev.sh and the Docker
#     build now gate on this script, so the files are part of the
#     gate, not an afterthought.
#   * (v0.0.36) frontend/static/favicon.ico must be a valid ICO and
#     frontend/static/favicon.png a valid PNG (magic bytes) — the
#     tab icon since v0.0.34 is the PNG, and a missing/corrupt
#     favicon used to survive every asset re-run unnoticed.
#
# Usage: scripts/check-icons.sh   (run from anywhere; paths are
# resolved relative to this script). scripts/download-assets.sh runs
# it after assembling the sprite, so a rebuild fails loudly too.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SPRITE="$ROOT/frontend/static/icons.svg"
MANIFEST="$ROOT/frontend/static/icons/manifest.txt"

if ! command -v python3 >/dev/null 2>&1; then
  echo "check-icons: python3 is required" >&2
  exit 2
fi

python3 - "$ROOT" "$SPRITE" "$MANIFEST" <<'PYEOF'
import glob, re, sys

root, sprite_path, manifest_path = sys.argv[1:4]

try:
    sprite_text = open(sprite_path, encoding="utf-8").read()
except OSError as e:
    print(f"check-icons: cannot read sprite {sprite_path}: {e}", file=sys.stderr)
    sys.exit(2)
sprite = set(re.findall(r'<symbol id="([^"]+)"', sprite_text))

# --- referenced names -------------------------------------------------
refs = {}  # name -> where it is referenced (for the error message)

def add(name, where):
    refs.setdefault(name, []).append(where)

for path in glob.glob(f"{root}/backend/src/**/*.rs", recursive=True):
    text = open(path, encoding="utf-8").read()
    rel = path[len(root) + 1:]
    for name in re.findall(r'icon\("([^"]+)"', text):
        add(name, rel)
    # icon(if cond { "a" } else { "b" }) — the plain regex above only
    # catches the first literal; catch the else-branch too.
    for a, b in re.findall(r'icon\(if [^)]*?"([^"]+)"[^)]*?"([^"]+)"', text):
        add(a, rel)
        add(b, rel)

icons_ts = f"{root}/frontend/src/icons.ts"
ts_text = open(icons_ts, encoding="utf-8").read()
# Quoted lowercase/dashed names: the picker entries. Group headings
# ("General", "Devices & hardware") contain capitals/spaces, so this
# pattern skips them.
for name in re.findall(r'"([a-z][a-z0-9-]*)"', ts_text):
    add(name, "frontend/src/icons.ts")

for path in glob.glob(f"{root}/frontend/src/**/*.ts", recursive=True):
    text = open(path, encoding="utf-8").read()
    rel = path[len(root) + 1:]
    for name in re.findall(r'icons\.svg#([A-Za-z0-9-]+)', text):
        # A ${name} template is covered by the icons.ts check above.
        if name.startswith("$"):
            continue
        add(name, rel)

# v0.0.18: CopyPasta keeps its historical Material Symbols names,
# but both frontend and backend now map them to the local Lucide
# sprite. Check the mapping VALUES as well as literal icon() calls.
cp_ts = f"{root}/frontend/src/apps/copypasta.ts"
cp_text = open(cp_ts, encoding="utf-8").read()
cp_map = re.search(r"const CP_ICON_MAP[^=]*= \{([\s\S]*?)\n\};", cp_text)
if cp_map:
    for name in re.findall(r': \"([a-z][a-z0-9-]*)\"', cp_map.group(1)):
        add(name, "frontend/src/apps/copypasta.ts (CP_ICON_MAP)")
cp_rs = f"{root}/backend/src/apps/copypasta/mod.rs"
rs_text = open(cp_rs, encoding="utf-8").read()
ms_fn = re.search(r"fn ms\(name: &str\)[\s\S]*?\n}\n", rs_text)
if ms_fn:
    for name in re.findall(r'=> \"([a-z][a-z0-9-]*)\"', ms_fn.group(0)):
        add(name, "backend/src/apps/copypasta/mod.rs (ms map)")

# --- manifest names ---------------------------------------------------
manifest = [l.strip() for l in open(manifest_path, encoding="utf-8")
            if l.strip() and not l.strip().startswith("#")]

problems = []
for name in sorted(set(refs)):
    if name not in sprite:
        where = ", ".join(sorted(set(refs[name])))
        problems.append(f"  MISSING from sprite: {name} (referenced in {where})")
for name in sorted(set(manifest)):
    if name not in sprite:
        problems.append(f"  MISSING from sprite: {name} (listed in frontend/static/icons/manifest.txt)")
for name in sorted(set(re.findall(r'"([a-z][a-z0-9-]*)"', ts_text))):
    if name not in manifest:
        problems.append(f"  MISSING from manifest: {name} (in frontend/src/icons.ts but not in manifest.txt — the next sprite rebuild would drop it)")
for name in sorted(set(re.findall(r': "([a-z][a-z0-9-]*)"', cp_map.group(1) if cp_map else ""))):
    if name not in manifest:
        problems.append(f"  MISSING from manifest: {name} (CopyPasta icon map — the next sprite rebuild would drop it)")

# --- icon files + favicons (v0.0.36) ----------------------------------
# The sprite is what the app serves, but the *.svg files are what the
# sprite is rebuilt from — and a fresh checkout has no files at all.
# Checking only the sprite let a post-git tree pass while it could
# not rebuild anything.
def valid_svg_file(path):
    try:
        with open(path, encoding="utf-8") as f:
            head = f.read(200)
    except OSError:
        return False
    return "<svg" in head

for name in sorted(set(manifest)):
    f = f"{root}/frontend/static/icons/{name}.svg"
    if not valid_svg_file(f):
        problems.append(f"  MISSING icon file: {name} (frontend/static/icons/{name}.svg is missing or not a valid SVG — run scripts/download-assets.sh)")

def valid_magic(path, magic):
    try:
        with open(path, "rb") as f:
            return f.read(len(magic)) == magic
    except OSError:
        return False

if not valid_magic(f"{root}/frontend/static/favicon.ico", b"\x00\x00\x01\x00"):
    problems.append("  MISSING/INVALID favicon: frontend/static/favicon.ico is missing or not a valid ICO — run scripts/download-assets.sh")
if not valid_magic(f"{root}/frontend/static/favicon.png", b"\x89PNG"):
    problems.append("  MISSING/INVALID favicon: frontend/static/favicon.png is missing or not a valid PNG — run scripts/download-assets.sh")

if problems:
    print("check-icons: FAIL — referenced icons missing from the sprite:")
    print("\n".join(problems))
    print(f"check-icons: {len(refs)} referenced names, {len(sprite)} symbols in sprite")
    sys.exit(1)

print(f"check-icons: OK — {len(refs)} referenced names, {len(manifest)} manifest entries, all present as {len(sprite)} symbols in the sprite ({len(manifest)} icon files + favicon.ico + favicon.png verified)")
PYEOF








