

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
# A failed download is retried (3 attempts, short backoff) when the
# failure looks transient (no answer, HTTP 429/5xx). A 4xx — notably
# 404 — is NOT retried: it means Lucide renamed or removed the icon
# upstream, and the fix is a new upstream_name() mapping below, not
# another attempt (v0.0.36: "bike" 404'd because Lucide renamed it
# to "person-cycling" on main, 2026-11-30 — the download had not
# gone offline at all). Retries also switch OFF after 3 icons in a
# row fail transiently: that means the network is down, not flaky,
# and retrying all 186 icons would take ~10 minutes of sleeping —
# the remaining icons then get one attempt each.
#
# Exit code: non-zero when the final check-icons run finds the assets
# still incomplete — e.g. an icon that has no file. A kept old sprite
# that still covers the icon means nothing renders blank, but the
# missing file still fails the gate, so the rename (or the network)
# has to be fixed and the script re-run.
#
# LUCIDE_BASE_URL overrides where icons are fetched from (default:
# Lucide main on raw.githubusercontent.com). The test harness
# (frontend/tests/download-assets-bike.test.mjs) points it at a
# local directory to simulate a missing/renamed icon with no network.
#
# Usage: scripts/download-assets.sh   (run from anywhere; paths are
# resolved relative to this script)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ICONS_DIR="$ROOT/frontend/static/icons"
MANIFEST="$ICONS_DIR/manifest.txt"
SPRITE="$ROOT/frontend/static/icons.svg"
BASE_URL="${LUCIDE_BASE_URL:-https://raw.githubusercontent.com/lucide-icons/lucide/main/icons}"

# Upstream renames (Lucide renamed these on main; the glyphs are the
# same as the old names, so the sprite keeps the manifest ids the code
# uses — icon("home"), icon("trash-2"), icon("filter")):
#   home -> house, trash-2 -> trash, filter -> funnel
#   bike -> person-cycling (v0.0.36: Lucide PR #5340, 2026-11-30,
#   "added consistent `person-*` icon group", renamed icons/bike.svg
#   to icons/person-cycling.svg on main — same bicycle glyph, redrawn.
#   The manifest id stays "bike": the picker (frontend/src/icons.ts)
#   and any saved user data use that name.)
upstream_name() {
  case "$1" in
    home) echo "house" ;;
    trash-2) echo "trash" ;;
    filter) echo "funnel" ;;
    bike) echo "person-cycling" ;;
    *) echo "$1" ;;
  esac
}

# True when the code can actually ask for this icon: the frontend
# picker (icons.ts), a backend icon("…") call, a literal
# /static/icons.svg#… use, or the CopyPasta icon maps. Used by the
# failure warning below, so Lock can tell at a glance whether a
# failed icon matters or is just a spare name.
is_referenced() {
  local n="$1"
  grep -q "\"$n\"" "$ROOT/frontend/src/icons.ts" "$ROOT/frontend/src/apps/copypasta.ts" "$ROOT/backend/src/apps/copypasta/mod.rs" 2>/dev/null ||
  grep -rq "icon(\"$n\"" "$ROOT/backend/src" 2>/dev/null ||
  grep -rq "icons\.svg#$n" "$ROOT/frontend/src" 2>/dev/null
}

downloaded=0; kept=0; failed=0
failed_names=""
mkdir -p "$ICONS_DIR"

# True when $1 is a non-empty file starting with <svg.
valid_svg() {
  [ -s "$1" ] && head -c 200 "$1" | grep -q '<svg'
}

# Download one icon, retrying TRANSIENT failures (no answer at all,
# HTTP 429, 5xx) up to 3 attempts with a short backoff. A 4xx is NOT
# retried: asking again cannot change a 404 — it means Lucide renamed
# or removed the icon upstream. Sets DL_CODE to the last HTTP code
# ("000" when curl never got an answer) for the failure message.
# RETRIES_OFF is set by the main loop once several icons in a row
# fail transiently (network down, not flaky): then this does one
# attempt and gives up, so an offline run stays fast.
DL_CODE=""
RETRIES_OFF=0
CONSEC_TRANSIENT=0
download_with_retry() {  # $1 = url, $2 = tmp file, $3 = icon name (for messages)
  local url="$1" tmp="$2" name="$3" attempt code rc
  DL_CODE=""
  for attempt in 1 2 3; do
    code="$(curl -sS --max-time 20 -o "$tmp" -w '%{http_code}' "$url" 2>/dev/null)"
    rc=$?
    DL_CODE="$code"
    if [ "$rc" -eq 0 ] && [ "$code" = "200" ] && valid_svg "$tmp"; then
      return 0
    fi
    # Transient? curl failed outright (000) or the server asked us to
    # back off / failed itself (429, 5xx). Anything else (notably a
    # 404) is final — retrying cannot help.
    case "$code" in
      000|429|5*) ;;
      *) return 1 ;;
    esac
    # Network down, not flaky (see main loop): one attempt is enough.
    if [ "$RETRIES_OFF" = "1" ]; then
      return 1
    fi
    if [ "$attempt" -lt 3 ]; then
      echo "retry    $name (attempt $attempt/3 failed, HTTP $code — retrying in ${attempt}s...)"
      sleep "$attempt"
    fi
  done
  return 1
}

while IFS= read -r name || [ -n "$name" ]; do
  # Skip blanks and comments.
  name="$(printf '%s' "$name" | tr -d '[:space:]')"
  [ -z "$name" ] && continue
  case "$name" in \#*) continue;; esac
  dest="$ICONS_DIR/$name.svg"
  tmp="$dest.tmp"
  src_name="$(upstream_name "$name")"
  if download_with_retry "$BASE_URL/$src_name.svg" "$tmp" "$name"; then
    CONSEC_TRANSIENT=0
    mv "$tmp" "$dest"
    downloaded=$((downloaded + 1))
    if [ "$src_name" != "$name" ]; then echo "ok       $name (upstream name: $src_name)"; else echo "ok       $name"; fi
  else
    rm -f "$tmp"
    # Track consecutive transient failures: three in a row means the
    # network is down, not flaky — switch retries off so the rest of
    # the run stays fast (one attempt each).
    case "$DL_CODE" in
      000|429|5*)
        CONSEC_TRANSIENT=$((CONSEC_TRANSIENT + 1))
        if [ "$CONSEC_TRANSIENT" -eq 3 ]; then
          RETRIES_OFF=1
          echo "note     several icons in a row failed transiently — assuming the network is down; remaining icons get one attempt each, no retries." >&2
        fi
        ;;
      *) CONSEC_TRANSIENT=0 ;;
    esac
    if valid_svg "$dest"; then
      kept=$((kept + 1))
      echo "kept     $name (download failed, existing file kept)"
    else
      failed=$((failed + 1))
      failed_names="$failed_names $name"
      if [ "$DL_CODE" = "404" ] || [ "$DL_CODE" = "410" ]; then
        echo "FAILED   $name (upstream HTTP $DL_CODE — Lucide renamed or removed this icon upstream; add/update its upstream_name() mapping in this script, then re-run; no usable file, icon will be missing from the sprite)" >&2
      elif [ "$DL_CODE" = "000" ]; then
        echo "FAILED   $name (no answer from upstream after 3 attempts — network or upstream down; no usable file, icon will be missing from the sprite)" >&2
      else
        echo "FAILED   $name (upstream HTTP $DL_CODE after 3 attempts; no usable file, icon will be missing from the sprite)" >&2
      fi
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
# Which manifest names are missing from the new assembly? The python
# step above prints them to stderr, but the keep/replace message
# needs the list too — and it must be facts, not a guess about why
# (v0.0.36: the old message blamed an "offline run with no icon
# files?" when the real cause was a single upstream 404 rename).
new_missing=""
for n in $(awk 'NF && $0 !~ /^#/' "$MANIFEST"); do
  grep -Fq "<symbol id=\"$n\"" "$SPRITE_TMP" 2>/dev/null || new_missing="$new_missing $n"
done
if [ "$new_symbols" -ge "$old_symbols" ] && [ "$new_symbols" -gt 0 ]; then
  mv "$SPRITE_TMP" "$SPRITE"
  echo "sprite: $SPRITE ($new_symbols symbols — replaced old $old_symbols)"
else
  rm -f "$SPRITE_TMP"
  echo "sprite: KEPT the existing $SPRITE ($old_symbols symbols) — the new assembly only had $new_symbols symbols (missing from the new assembly:${new_missing:- none listed}). The kept sprite is what the app serves; fix the FAILED icon(s) above and re-run." >&2
fi

symbols="$(grep -c '<symbol ' "$SPRITE" 2>/dev/null || echo 0)"
size="$(wc -c < "$SPRITE" 2>/dev/null || echo 0)"
echo "------------------------------------------------------------"
echo "downloaded: $downloaded   kept (download failed): $kept   failed: $failed"
echo "sprite: $SPRITE ($symbols symbols, $size bytes)"
if [ "$failed" -gt 0 ]; then
  for name in $failed_names; do
    if is_referenced "$name"; then ref="referenced by the code (icon picker / icon() call)"; else ref="not referenced by the code"; fi
    if grep -Fq "<symbol id=\"$name\"" "$SPRITE" 2>/dev/null; then cov="the sprite in use still contains it, so nothing renders blank"; else cov="the sprite in use does NOT contain it — anything using this icon renders blank"; fi
    echo "WARNING: $name failed to download and has no file — $ref; $cov. Fix the cause above and re-run when it is fixed." >&2
  done
fi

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
# ---- Generated favicon (v0.0.33, PNG added v0.0.34) ----------------
# Lock ran this script "just in case" when the tab icon was missing,
# but it only ever fetched Lucide icons — the favicon is generated
# by scripts/make-favicon.py, so a missing/corrupt favicon.ico
# survived every re-run. Regenerate it when it is missing or not a
# valid ICO (magic bytes 00 00 01 00), and regenerate favicon.png
# (the tab icon since v0.0.34) when it is missing or not a valid
# PNG (magic bytes 89 50 4E 47). Best-effort only: if python3/Pillow
# is unavailable, warn and carry on — never fail the script over
# it. Regenerated files reach dist/ (and therefore /favicon.ico +
# /static/favicon.ico + /static/favicon.png) on the next frontend
# build; ./dev.sh rebuilds on every start.
FAVICON="$ROOT/frontend/static/favicon.ico"
FAVICON_PNG="$ROOT/frontend/static/favicon.png"
if [ ! -s "$FAVICON" ] || [ "$(head -c 4 "$FAVICON" 2>/dev/null | od -An -tx1 | tr -d ' \n')" != "00000100" ] \
  || [ ! -s "$FAVICON_PNG" ] || [ "$(head -c 4 "$FAVICON_PNG" 2>/dev/null | od -An -tx1 | tr -d ' \n')" != "89504e47" ]; then
  if python3 -c "import PIL" 2>/dev/null; then
    if python3 "$ROOT/scripts/make-favicon.py"; then
      echo "ok       frontend/static/favicon.ico + favicon.png (regenerated — dist/ picks them up on the next frontend build)"
    else
      echo "WARNING: scripts/make-favicon.py failed — the favicon was not regenerated." >&2
    fi
  else
    echo "WARNING: the favicon is missing or invalid and Pillow is not installed — run: python3 scripts/make-favicon.py (needs Pillow), then npm run build in frontend/." >&2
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








