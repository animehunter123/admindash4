#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

OUT="paste.txt"
TMP_LIST="$(mktemp)"
TMP_SORTED="$(mktemp)"

trap 'rm -f "$TMP_LIST" "$TMP_SORTED"' EXIT

: > "$OUT"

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
            -name notes \
        \) -prune -o \
        -type f -print
    echo
    echo "===== SOURCE FILES ====="
} >> "$OUT"

# Collect files, excluding directories we don't need.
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
        -name notes \
    \) -prune -o \
    -type f -print0 > "$TMP_LIST"

sort -z "$TMP_LIST" > "$TMP_SORTED"

while IFS= read -r -d '' file; do

    base="$(basename "$file")"

    case "$file" in
        # Generated output
        *paste.txt|*.orig|*.log|*" (1)"*)
            continue
            ;;

        # Private keys and credentials
        */id_rsa|*/id_ed25519|*.pem|*.key|*.p12|*.pfx|*.keystore)
            continue
            ;;

        # Generated frontend assets
        */frontend/static/icons/*.svg)
            continue
            ;;

        # Binary assets
        *.png|*.jpg|*.jpeg|*.gif|*.ico|*.webp|*.avif|*.pdf|\
        *.woff|*.woff2|*.ttf|*.otf|*.eot|*.wasm|*.zip|*.gz|\
        *.pack|*.idx|*.rev|*.so|*.dylib|*.dll|*.exe|*.bin)
            continue
            ;;
    esac

    # Keep Cargo.lock, but skip other lockfiles.
    case "$base" in
        Cargo.lock)
            ;;
        *.lock)
            continue
            ;;
    esac

    # Skip files that are too large.
    size="$(stat -c%s "$file")"

    if [ "$size" -gt 250000 ]; then
        echo "SKIP (too large, $size bytes): $file" >&2
        continue
    fi

    # Skip binary files that weren't covered by extensions.
    if ! grep -Iq . "$file"; then
        echo "SKIP (binary): $file" >&2
        continue
    fi

    {
        echo
        echo "===== FILE: $file ====="
        echo
        cat "$file"
        echo
    } >> "$OUT"

done < "$TMP_SORTED"

echo "========================================"
echo "Wrote $OUT"
echo "Files included: $(grep -c '^===== FILE:' "$OUT")"
echo "Output size: $(du -h "$OUT" | cut -f1)"
echo "========================================"


echo "Finally a quick bash command of pwd ; ls -lR..... output for you..."
pwd
ls -lR 



