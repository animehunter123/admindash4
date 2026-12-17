
#!/usr/bin/env bash
# concatenate-code.sh — build paste.txt, the full source of admindash4,
# for sending to Muse to study and build the next version.
#
# Run from the project root:   ./concatenate-code.sh
# Output:                      paste.txt  (in the project root)
#
# What changed vs the old version (v0.0.53 and earlier), and why:
#   1. NO size limit any more. The old script skipped every file over
#      250,000 bytes, which silently dropped the three biggest files
#      in the project — backend/src/admin.rs, backend/src/apps/dnsdhcp/mod.rs
#      and frontend/src/app.ts — so the backend would not compile and the
#      frontend would not build. Big text files are now always included;
#      files over 1 MB just get a NOTE line so you can see them.
#   2. notes/ is INCLUDED now. The old script pruned the whole notes/
#      folder, so all the guides, changelogs, TODO and the 150 exercises
#      never reached the paste. A "full-source zip" needs them.
#   3. data/ is EXCLUDED now. The old script did not prune data/, so the
#      paste contained your LIVE data/admindash4.json, run history and
#      backups — your live edits and server data, which must never be
#      pasted anywhere. data/ is runtime state, not source.
#   4. The script now CHECKS ITSELF before it finishes. It verifies a
#      list of files Muse needs (below, REQUIRED_FILES), verifies that
#      notes/ contributed files, and refuses to call the paste good —
#      it exits 1 with a big warning — if anything required is missing.
#      Do not send paste.txt until this script exits 0.
#   5. Empty files are no longer mistaken for binary files. The old
#      binary test skipped empty text files; they are now included.
#
# What is still deliberately left OUT (and why it is safe):
#   - .git, node_modules, target, dist, coverage, __pycache__, .venv:
#     generated / downloaded, rebuilt by cargo / npm.
#   - data/: live runtime data, history, backups (see 3 above).
#   - frontend/static/icons/*.svg: the 186 icon files, re-downloaded by
#     scripts/download-assets.sh. The assembled icons.svg sprite IS included.
#   - Binary files (*.png, *.mp4, *.zip, fonts, executables, ...): they
#     cannot be pasted as text, and the app rebuilds or re-downloads them.
#   - Private keys and credentials (id_rsa, *.pem, *.key, .env): never paste.
#   - Other lockfiles (except Cargo.lock): Cargo.lock is kept on purpose.
#
# Generated file to know about: i18n/catalog.json is built from
# i18n/frag-*.json by `python3 scripts/merge-i18n.py`. If it is missing
# on disk the script warns you (it is not fatal — Muse can regenerate it),
# but run the merge first so the paste contains the real catalog.
set -euo pipefail

cd "$(dirname "$0")"

OUT="paste.txt"
TMP_LIST="$(mktemp)"
TMP_SORTED="$(mktemp)"
SKIPPED="$(mktemp)"
INCLUDED="$(mktemp)"

TMP_LARGEST="$(mktemp)"

trap 'rm -f "$TMP_LIST" "$TMP_SORTED" "$SKIPPED" "$INCLUDED" "$TMP_LARGEST"' EXIT

# --- Files Muse must be able to see. If any of these is on disk but
# --- does not make it into paste.txt, the script fails loudly.
# --- (Add to this list whenever a new big/important file appears.)
REQUIRED_FILES=(
  VERSION
  backend/Cargo.toml
  backend/Cargo.lock
  backend/src/main.rs
  backend/src/lib.rs
  backend/src/model.rs
  backend/src/schema.rs
  backend/src/layout.rs
  backend/src/store.rs
  backend/src/trash.rs
  backend/src/admin.rs
  backend/src/apps/dnsdhcp/mod.rs
  backend/src/apps/kanban/mod.rs
  backend/src/apps/widgets/mod.rs
  backend/src/apps/copypasta/mod.rs
  backend/src/apps/remoteshell/mod.rs
  backend/src/apps/board/mod.rs
  backend/src/apps/buttonboard/mod.rs
  backend/src/apps/links/mod.rs
  frontend/package.json
  frontend/src/app.ts
  frontend/src/apps/kanban.ts
  frontend/src/apps/copypasta.ts
  frontend/src/apps/dnsdhcp.ts
)

: >"$OUT"
: >"$SKIPPED"
: >"$INCLUDED"

# Directories to prune, in BOTH find commands below.
# Keep the two lists identical. NOTE: notes/ is NOT in this list
# any more, and data/ IS — see the header comment.
#   (find's -prune needs the list written out twice; there is no
#    variable form that stays readable, so they are duplicated.)
{
  echo "===== PROJECT STRUCTURE ====="
  find . \
    -type d \( \
    -name .git -o \
    -name node_modules -o \
    -name target -o \
    -name dist -o \
    -name .meteor -o \
    -name .next -o \
    -name coverage -o \
    -name __pycache__ -o \
    -name .venv -o \
    -name venv -o \
    -name data -o \
    -name test-results -o \
    -name .auth -o \
    -name playwright-report \
    \) -prune -o \
    -type f -print
  echo
  echo "===== SOURCE FILES ====="
} >>"$OUT"

# Collect files, excluding the pruned directories above.
find . \
  -type d \( \
  -name .git -o \
  -name node_modules -o \
  -name target -o \
  -name dist -o \
  -name .meteor -o \
  -name .next -o \
  -name coverage -o \
  -name __pycache__ -o \
  -name .venv -o \
  -name venv -o \
  -name data -o \
  -name test-results -o \
  -name .auth -o \
  -name playwright-report \
  \) -prune -o \
  -type f -print0 >"$TMP_LIST"

sort -z "$TMP_LIST" >"$TMP_SORTED"

# skip <file> <reason> — records every file left out, so the end
# of the run can show exactly what was skipped and why. Nothing
# is ever skipped silently any more.
skip() {
  printf '%s\t%s\n' "$1" "$2" >>"$SKIPPED"
}

while IFS= read -r -d '' file; do

  base="$(basename "$file")"

  case "$file" in
  # This script's own output, and editor/backup/log files.
  *paste.txt | *.orig | *.log | *" (1)"*)
    skip "$file" "own-output-or-log"
    continue
    ;;
  # Private keys, credentials and environment files. Never paste.
  */id_rsa* | */id_ed25519* | *.pem | *.key | *.p12 | *.pfx | *.keystore | .env | *.env)
    skip "$file" "private-key-or-credential"
    continue
    ;;
  # The 186 downloadable icon files — re-downloaded by
  # scripts/download-assets.sh. The sprite itself is kept.
  */frontend/static/icons/*.svg)
    skip "$file" "downloadable-icon"
    continue
    ;;
  # Binary assets: cannot be pasted as text.
  *.png | *.jpg | *.jpeg | *.gif | *.ico | *.webp | *.avif | *.pdf | *.mp4 | *.mov | \
    *.woff | *.woff2 | *.ttf | *.otf | *.eot | *.wasm | *.zip | *.gz | *.tar | \
    *.pack | *.idx | *.rev | *.so | *.dylib | *.dll | *.exe | *.bin)
    skip "$file" "binary-asset"
    continue
    ;;
  esac

  # Keep Cargo.lock, but skip other lockfiles.
  case "$base" in
  Cargo.lock)
    ;;
  *.lock)
    skip "$file" "other-lockfile"
    continue
    ;;
  esac

  # Skip binary files that weren't covered by the extensions above.
  # Empty files are text, not binary — include them.
  if [ -s "$file" ] && ! grep -Iq . "$file"; then
    skip "$file" "binary-content"
    continue
  fi

  # NO size limit: a big source file is still a source file.
  # Just note the very large ones so they are visible in the log.
  size="$(stat -c%s "$file" 2>/dev/null || stat -f%z "$file")"
  if [ "$size" -gt 1000000 ]; then
    echo "NOTE (large file, included anyway, $size bytes): $file" >&2
  fi

  {
    echo
    echo "===== FILE: $file ====="
    echo
    cat "$file"
    echo
  } >>"$OUT"
  printf '%s\n' "$file" >>"$INCLUDED"

done <"$TMP_SORTED"

# --- Self-check: did everything Muse needs actually make it in? ---
echo
echo "========================================"
echo "Checking paste.txt ..."
echo "========================================"

FAIL=0

for req in "${REQUIRED_FILES[@]}"; do
  if [ ! -e "./$req" ]; then
    echo "MISSING ON DISK: ./$req  (not the script's fault — the file is not in this tree)"
    FAIL=1
  elif ! grep -qxF "./$req" "$INCLUDED"; then
    echo "MISSING FROM PASTE: ./$req  (on disk but not included — script bug, do not send this paste)"
    FAIL=1
  fi
done

# notes/ must contribute at least one file.
NOTES_INCLUDED="$(grep -c '^\./notes/' "$INCLUDED" || true)"
if [ "$NOTES_INCLUDED" -eq 0 ]; then
  echo "MISSING FROM PASTE: ./notes/ contributed 0 files — the guides and exercises are absent"
  FAIL=1
else
  echo "notes/: $NOTES_INCLUDED files included"
fi

# i18n/catalog.json is generated; warn, don't fail.
if [ ! -e ./i18n/catalog.json ]; then
  echo "WARNING: ./i18n/catalog.json is missing on disk — run 'python3 scripts/merge-i18n.py' first so the paste contains the real catalog (Muse can regenerate it, so this is not fatal)"
fi

# --- Summary ---
echo
echo "========================================"
echo "Wrote $OUT"
echo "Files included: $(grep -c '^===== FILE:' "$OUT")"
echo "Output size: $(du -h "$OUT" | cut -f1)"
echo "Largest included files:"
while IFS= read -r f; do
  bytes="$(stat -c%s "$f" 2>/dev/null || stat -f%z "$f")"
  printf '%s\t%s\n' "$bytes" "$f"
done <"$INCLUDED" | sort -rn >"$TMP_LARGEST"
# (sorted to a file first, not piped into head — piping into head
#  can kill the script with SIGPIPE under `set -o pipefail`.)
head -5 "$TMP_LARGEST" | while IFS="$(printf '\t')" read -r bytes f; do
  echo "  $bytes bytes  $f"
done
if [ -s "$SKIPPED" ]; then
  echo "Files skipped: $(wc -l <"$SKIPPED") (by reason — all deliberate, see below)"
  awk -F'\t' '{print $2}' "$SKIPPED" | sort | uniq -c | sort -rn | while read -r count reason; do
    echo "  $count x $reason"
  done
else
  echo "Files skipped: 0"
fi
echo "========================================"

if [ "$FAIL" -ne 0 ]; then
  echo
  echo "!!! DO NOT SEND THIS PASTE — required files are missing (see above). !!!"
  echo "Fix the cause, re-run ./concatenate-code.sh, and only send paste.txt"
  echo "once this script exits 0."
  exit 1
fi

echo "All checks passed — paste.txt is safe to send."


