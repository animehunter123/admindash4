#!/usr/bin/env bash
# Downloads the Lucide icons listed in frontend/static/icons/manifest.txt
# (MIT, https://lucide.dev) into frontend/static/icons/ and assembles
# frontend/static/icons.svg — a <symbol> sprite the shell references as
# /static/icons.svg#<name> (see layout.rs → icon()).
#
# Idempotent and offline-safe: a failed download keeps the existing file
# and only warns — nothing is ever deleted. Re-running it only
# re-downloads icons whose files are missing or invalid.
#
# Usage: scripts/download-assets.sh   (run from anywhere; paths are
# resolved relative to this script)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ICONS_DIR="$ROOT/frontend/static/icons"
MANIFEST="$ICONS_DIR/manifest.txt"
SPRITE="$ROOT/frontend/static/icons.svg"
BASE_URL="https://raw.githubusercontent.com/lucide-icons/lucide/main/icons"

# Upstream renames (Lucide renamed these on main; the glyphs are the
# same as the old names, so the sprite keeps the manifest ids the code
# uses — icon("home"), icon("trash-2"), icon("filter")):
#   home -> house, trash-2 -> trash, filter -> funnel
upstream_name() {
  case "$1" in
    home) echo "house" ;;
    trash-2) echo "trash" ;;
    filter) echo "funnel" ;;
    *) echo "$1" ;;
  esac
}

downloaded=0; kept=0; failed=0
mkdir -p "$ICONS_DIR"

# True when $1 is a non-empty file starting with <svg.
valid_svg() {
  [ -s "$1" ] && head -c 200 "$1" | grep -q '<svg'
}

while IFS= read -r name || [ -n "$name" ]; do
  # Skip blanks and comments.
  name="$(printf '%s' "$name" | tr -d '[:space:]')"
  [ -z "$name" ] && continue
  case "$name" in \#*) continue;; esac
  dest="$ICONS_DIR/$name.svg"
  tmp="$dest.tmp"
  src_name="$(upstream_name "$name")"
  if curl -fsSL --max-time 20 -o "$tmp" "$BASE_URL/$src_name.svg" 2>/dev/null && valid_svg "$tmp"; then
    mv "$tmp" "$dest"
    downloaded=$((downloaded + 1))
    if [ "$src_name" != "$name" ]; then echo "ok       $name (upstream name: $src_name)"; else echo "ok       $name"; fi
  else
    rm -f "$tmp"
    if valid_svg "$dest"; then
      kept=$((kept + 1))
      echo "kept     $name (download failed, existing file kept)"
    else
      failed=$((failed + 1))
      echo "FAILED   $name (no usable file; icon will be missing from the sprite)" >&2
    fi
  fi
done < "$MANIFEST"

# Assemble the sprite into a TEMP file first, then only replace the
# shipped sprite when the new one is at least as complete as the old
# one. The individual *.svg files are NOT in the tree (they are
# excluded from zips by design and return via this script), so on an
# offline run every download fails and the assembly would otherwise
# write an EMPTY sprite over the good one — v0.0.27 caught exactly
# that: a 69-byte, 0-symbol sprite replaced the 186-symbol one.
# Never let a failed/offline run destroy the sprite we already have.
SPRITE_TMP="$SPRITE.tmp"
old_symbols=0
[ -f "$SPRITE" ] && old_symbols="$(grep -c '<symbol ' "$SPRITE" 2>/dev/null || echo 0)"
if command -v python3 >/dev/null 2>&1; then
  python3 - "$ICONS_DIR" "$MANIFEST" "$SPRITE_TMP" <<'PYEOF'
import re, sys
icons_dir, manifest, sprite = sys.argv[1:4]
names = []
for line in open(manifest):
    n = line.strip()
    if n and not n.startswith("#"):
        names.append(n)
out = ['<svg xmlns="http://www.w3.org/2000/svg" style="display:none">']
missing = []
for name in names:
    try:
        text = open(f"{icons_dir}/{name}.svg", encoding="utf-8").read()
    except OSError:
        missing.append(name)
        continue
    m = re.search(r'<svg[^>]*viewBox="([^"]+)"[^>]*>(.*)</svg>', text, re.S)
    if not m:
        missing.append(name)
        continue
    viewbox, inner = m.group(1), m.group(2).strip()
    out.append(f'<symbol id="{name}" viewBox="{viewbox}">{inner}</symbol>')
out.append('</svg>')
open(sprite, "w", encoding="utf-8").write("\n".join(out) + "\n")
print(f"sprite: {len(out) - 2} symbols, {len(missing)} missing")
for name in missing:
    print(f"  missing from sprite: {name}", file=sys.stderr)
PYEOF
else
  {
    echo '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">'
    while IFS= read -r name || [ -n "$name" ]; do
      name="$(printf '%s' "$name" | tr -d '[:space:]')"
      [ -z "$name" ] && continue
      case "$name" in \#*) continue;; esac
      f="$ICONS_DIR/$name.svg"
      valid_svg "$f" || continue
      vb="$(sed -n 's/.*viewBox="\([^"]*\)".*/\1/p' "$f" | head -1)"
      inner="$(sed -e 's/^<svg[^>]*>//' -e 's|</svg>$||' "$f" | tr -d '\n')"
      printf '<symbol id="%s" viewBox="%s">%s</symbol>\n' "$name" "$vb" "$inner"
    done < "$MANIFEST"
    echo '</svg>'
  } > "$SPRITE_TMP"
fi
new_symbols="$(grep -c '<symbol ' "$SPRITE_TMP" 2>/dev/null || echo 0)"
if [ "$new_symbols" -ge "$old_symbols" ] && [ "$new_symbols" -gt 0 ]; then
  mv "$SPRITE_TMP" "$SPRITE"
  echo "sprite: $SPRITE ($new_symbols symbols — replaced old $old_symbols)"
else
  rm -f "$SPRITE_TMP"
  echo "sprite: KEPT the existing $SPRITE ($old_symbols symbols) — the new assembly only had $new_symbols (offline run with no icon files?); re-run when online." >&2
fi

symbols="$(grep -c '<symbol ' "$SPRITE" 2>/dev/null || echo 0)"
size="$(wc -c < "$SPRITE" 2>/dev/null || echo 0)"
echo "------------------------------------------------------------"
echo "downloaded: $downloaded   kept (download failed): $kept   failed: $failed"
echo "sprite: $SPRITE ($symbols symbols, $size bytes)"
[ "$failed" -gt 0 ] && echo "WARNING: $failed icon(s) failed and have no file — re-run when online." >&2

# ---- Material Symbols Rounded (legacy optional asset) ------------
# The original Meteor CopyPasta used Material Symbols ligatures.
# admindash4 v0.0.18 maps those names to the local Lucide sprite, so
# this optional font is no longer fetched during normal builds. Set
# FETCH_MATERIAL_SYMBOLS=1 to retrieve it for legacy markup.
if [ "${FETCH_MATERIAL_SYMBOLS:-0}" = "1" ]; then
# The baseline kept only public/fonts/fonts.css — the woff2 itself
# was never committed (public/fonts/material-symbols/ does not
# exist), so vendor it here. Two sources, in order:
#   1. the baseline's own woff2, if it ever turns up;
#   2. Google Fonts: fetch the css2 stylesheet with a woff2-capable
#      user agent and download the woff2 URL it names, pinning a
#      single static instance (opsz 24, wght 400, FILL 0, GRAD 0 —
#      ~375 KB, not the ~5.4 MB full variable font).
# The font + a small local @font-face CSS land in
# frontend/static/fonts/ and are served as /static (build.mjs copies
# frontend/static/ into dist/). Offline-safe like the rest of this
# script: a failed download keeps the existing file and only warns —
# if no woff2 can be had, current CopyPasta still renders via Lucide.
FONTS_DIR="$ROOT/frontend/static/fonts"
FONT_FILE="$FONTS_DIR/MaterialSymbolsRounded.woff2"
FONT_CSS="$FONTS_DIR/fonts.css"
BASELINE_WOFF2="$ROOT/../admindash4-baseline-v2/old/copypasta2/app/public/fonts/material-symbols/MaterialSymbolsRounded.woff2"
mkdir -p "$FONTS_DIR"

# True when $1 is a non-empty woff2 (magic "wOF2").
valid_woff2() {
  [ -s "$1" ] && [ "$(head -c 4 "$1" 2>/dev/null)" = "wOF2" ]
}

ms_status=""
if valid_woff2 "$BASELINE_WOFF2"; then
  cp "$BASELINE_WOFF2" "$FONT_FILE"
  ms_status="ok       Material Symbols Rounded (baseline woff2)"
elif valid_woff2 "$FONT_FILE"; then
  ms_status="kept     Material Symbols Rounded (existing file kept)"
else
  css_tmp="$FONTS_DIR/.fonts-css.tmp"
  woff2_url=""
  if curl -fsSL --max-time 20 -A "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36" \
      "https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0,0" \
      -o "$css_tmp" 2>/dev/null; then
    woff2_url="$(grep -o 'https://[^)]*\.woff2' "$css_tmp" 2>/dev/null | head -1)"
  fi
  rm -f "$css_tmp"
  if [ -n "$woff2_url" ] && curl -fsSL --max-time 60 -o "$FONT_FILE.tmp" "$woff2_url" 2>/dev/null && valid_woff2 "$FONT_FILE.tmp"; then
    mv "$FONT_FILE.tmp" "$FONT_FILE"
    ms_status="ok       Material Symbols Rounded (Google Fonts: $woff2_url)"
  else
    rm -f "$FONT_FILE.tmp"
    if valid_woff2 "$FONT_FILE"; then
      ms_status="kept     Material Symbols Rounded (download failed, existing file kept)"
    else
      ms_status="FAILED   Material Symbols Rounded (no usable file; current CopyPasta still uses Lucide SVGs)"
      echo "$ms_status" >&2
    fi
  fi
fi
case "$ms_status" in
  FAILED*) : ;; # already reported on stderr above
  *) echo "$ms_status" ;;
esac

# Local @font-face CSS (written whenever the woff2 exists, so the
# file and the CSS can never drift apart).
if valid_woff2 "$FONT_FILE"; then
  cat > "$FONT_CSS" <<'CSSEOF'
/* Material Symbols Rounded — vendored by scripts/download-assets.sh
   (single static instance: opsz 24, wght 400, FILL 0, GRAD 0).
   Served as /static/fonts/fonts.css; the woff2 sits next to it.
   The Meteor CopyPasta app used these exact ligature names, so the
   icons on /copypasta match the original. */
@font-face {
  font-family: 'Material Symbols Rounded';
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url('./MaterialSymbolsRounded.woff2') format('woff2');
}

.material-symbols-rounded {
  font-family: 'Material Symbols Rounded';
  font-weight: normal;
  font-style: normal;
  font-size: 24px;
  line-height: 1;
  letter-spacing: normal;
  text-transform: none;
  display: inline-block;
  white-space: nowrap;
  word-wrap: normal;
  direction: ltr;
  -webkit-font-feature-settings: 'liga';
  -webkit-font-smoothing: antialiased;
  font-variation-settings:
    'FILL' 0,
    'wght' 400,
    'GRAD' 0,
    'opsz' 24;
}
CSSEOF
  echo "ok       frontend/static/fonts/fonts.css"
fi
fi # FETCH_MATERIAL_SYMBOLS=1
# ---- Generated favicon (v0.0.33) -------------------------------------
# Lock ran this script "just in case" when the tab icon was missing,
# but it only ever fetched Lucide icons — the favicon is generated
# by scripts/make-favicon.py, so a missing/corrupt favicon.ico
# survived every re-run. Regenerate it when it is missing or not a
# valid ICO (magic bytes 00 00 01 00). Best-effort only: if
# python3/Pillow is unavailable, warn and carry on — never fail
# the script over it. A regenerated static/favicon.ico reaches
# dist/ (and therefore /favicon.ico + /static/favicon.ico) on the
# next frontend build; ./dev.sh rebuilds on every start.
FAVICON="$ROOT/frontend/static/favicon.ico"
if [ ! -s "$FAVICON" ] || [ "$(head -c 4 "$FAVICON" 2>/dev/null | od -An -tx1 | tr -d ' \n')" != "00000100" ]; then
  if python3 -c "import PIL" 2>/dev/null; then
    if python3 "$ROOT/scripts/make-favicon.py"; then
      echo "ok       frontend/static/favicon.ico (regenerated — dist/ picks it up on the next frontend build)"
    else
      echo "WARNING: scripts/make-favicon.py failed — the favicon was not regenerated." >&2
    fi
  else
    echo "WARNING: $FAVICON is missing or invalid and Pillow is not installed — run: python3 scripts/make-favicon.py (needs Pillow), then npm run build in frontend/." >&2
  fi
fi

# v3.5 §2: every icon the code references must be in the sprite —
# fail the build loudly if one is missing, instead of shipping a
# blank icon again. (check-icons.sh covers the Rust icon("…") calls,
# the icons.ts picker names, and the manifest itself.) Run it via
# bash — the script itself is not +x in the tree, so a -x test would
# always skip it (v0.0.27: that skip hid the empty-sprite failure).
if [ -f "$ROOT/scripts/check-icons.sh" ]; then
  bash "$ROOT/scripts/check-icons.sh" || exit 1
else
  echo "WARNING: scripts/check-icons.sh not found — icon check skipped." >&2
fi
exit 0




