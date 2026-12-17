
#!/usr/bin/env python3
"""Exercise-course generator for admindash4's notes/ tree.

The whole course lives in ONE tree, organised by language then level:

  notes/exercises/<language>/<level>/<NNN>-<slug>/README.md
  notes/exercises/future/<track>/<NNN>-<slug>/README.md   (future tech)

Reads curated exercise *definitions* (hand-written, one JSON file per
track) from `notes/exercises/generator/defs/`, mirroring the course
layout (`defs/<language>/<level>.json`, `defs/future/<track>.json`),
and generates any missing exercise READMEs plus each track's index
README (rebuilt by scanning the folders).

Definitions are the source of truth for NEW exercises; folders that
already exist are never overwritten (delete a folder to regenerate it).
Every exercise README is hint-only: concept, task, starter, hints —
there is deliberately no solution section, and the verifier at the
bottom of this file fails if one sneaks in.

Definition file shape:
{
  "track": "rust/advanced",
  "path": "rust/advanced",           // folder under notes/exercises/
  "lang": "rust",                    // fenced-code language for starters
  "title": "Rust — Advanced",        // track index heading
  "blurb": "One or two sentences describing the track.",
  "exercises": [
    {"n": 51, "slug": "array-map", "title": "Mapping Arrays",
     "concept": "One-sentence concept.",
     "task": "What to build. Requirements can follow as prose.",
     "starter": "// starter code",
     "hints": ["hint one", "hint two", "hint three"]}
  ]
}

Usage:
  python3 notes/exercises/generator/exercises-generator.py [--defs <dir>] [--verify]
  --verify only: check the course has exactly 19 tracks of exactly
  100 exercise folders each, every folder has a README.md, and no
  README contains a solution section.
"""
import argparse
import json
import re
import sys
from pathlib import Path

GENERATOR_DIR = Path(__file__).resolve().parent
EXERCISES = GENERATOR_DIR.parent          # notes/exercises/
DEFAULT_DEFS = GENERATOR_DIR / "defs"
EXPECTED_TRACKS = 19
EXPECTED_PER_TRACK = 100
SOLUTION_MARKERS = ("## solution", "## answer", "## worked solution")


def parse_existing(readme: Path):
    """(num, title, concept) from a generated/hand-written README."""
    text = readme.read_text(encoding="utf-8")
    m = re.search(r"^#\s*(\d+)\s*[—-]\s*(.+)$", text, re.M)
    if not m:
        return None
    concept = ""
    cm = re.search(r"## Concept\s*\n\s*(.+)", text)
    if cm:
        concept = cm.group(1).strip()
    return int(m.group(1)), m.group(2).strip(), concept


def exercise_readme(lang: str, ex: dict) -> str:
    hints = "\n".join(f"- {h}" for h in ex["hints"])
    return f"""# {ex['n']:03d} — {ex['title']}

## Concept

{ex['concept']}

## Task

{ex['task']}

## Starter

```{lang}
{ex['starter']}
```

## Hints

{hints}

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.
"""


def rebuild_index(track_dir: Path, title: str, blurb: str) -> int:
    rows = []
    for folder in sorted(track_dir.iterdir()):
        if not folder.is_dir():
            continue
        readme = folder / "README.md"
        if not readme.exists():
            continue
        parsed = parse_existing(readme)
        if parsed is None:
            continue
        num, ex_title, concept = parsed
        rows.append((num, folder.name, ex_title, concept))
    rows.sort()
    lines = [
        f"# {title}",
        "",
        blurb,
        "",
        "Hint-only exercises — no solutions are included. Work in learning order.",
        "",
        "| # | Exercise | Concept |",
        "|---|----------|---------|",
    ]
    for num, folder, ex_title, concept in rows:
        lines.append(f"| {num} | [{ex_title}]({folder}/README.md) | {concept} |")
    lines.append("")
    (track_dir / "README.md").write_text("\n".join(lines), encoding="utf-8")
    return len(rows)


def load_defs(defs_root: Path):
    for defs_file in sorted(defs_root.rglob("*.json")):
        yield defs_file, json.loads(defs_file.read_text(encoding="utf-8"))


def generate(defs_root: Path) -> None:
    for defs_file, data in load_defs(defs_root):
        path, lang = data["path"], data.get("lang", "text")
        track_dir = EXERCISES / path
        track_dir.mkdir(parents=True, exist_ok=True)
        made = skipped = 0
        for ex in data["exercises"]:
            folder = track_dir / f"{ex['n']:03d}-{ex['slug']}"
            readme = folder / "README.md"
            if readme.exists():
                skipped += 1
                continue
            folder.mkdir(parents=True, exist_ok=True)
            readme.write_text(exercise_readme(lang, ex), encoding="utf-8")
            made += 1
        count = rebuild_index(track_dir, data["title"], data["blurb"])
        print(f"{path}: +{made} new, {skipped} existing kept, index has {count}")


def course_tracks() -> list:
    """Every leaf track folder in the course tree, as paths relative
    to notes/exercises/ (e.g. 'rust/advanced', 'future/sqlx')."""
    tracks = []
    for lang_dir in sorted(EXERCISES.iterdir()):
        if not lang_dir.is_dir() or lang_dir.name == "generator":
            continue
        for level_dir in sorted(lang_dir.iterdir()):
            if level_dir.is_dir():
                tracks.append(f"{lang_dir.name}/{level_dir.name}")
    return tracks


def verify(defs_root: Path) -> int:
    bad = 0
    expected = sorted(data["path"] for _, data in load_defs(defs_root))
    actual = course_tracks()
    if len(expected) != EXPECTED_TRACKS:
        print(f"BAD defs define {len(expected)} tracks, expected {EXPECTED_TRACKS}")
        bad += 1
    if actual != expected:
        print(f"BAD track folders {actual} do not match defs {expected}")
        bad += 1
    total = 0
    for path in expected:
        track_dir = EXERCISES / path
        folders = [d for d in track_dir.iterdir() if d.is_dir()] if track_dir.exists() else []
        missing = [d.name for d in folders if not (d / "README.md").exists()]
        solved = []
        for d in folders:
            readme = d / "README.md"
            if readme.exists() and any(
                m in readme.read_text(encoding="utf-8").lower() for m in SOLUTION_MARKERS
            ):
                solved.append(d.name)
        total += len(folders)
        status = "OK " if len(folders) == EXPECTED_PER_TRACK and not missing and not solved else "BAD"
        if status == "BAD":
            bad += 1
        print(f"{status} exercises/{path}: {len(folders)} exercises"
              + (f", missing README: {missing}" if missing else "")
              + (f", SOLUTION MARKERS: {solved}" if solved else ""))
    print(f"TOTAL: {len(expected)} tracks, {total} exercises "
          f"(expected {EXPECTED_TRACKS}x{EXPECTED_PER_TRACK} = {EXPECTED_TRACKS * EXPECTED_PER_TRACK})")
    if total != EXPECTED_TRACKS * EXPECTED_PER_TRACK:
        bad += 1
    return bad


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--defs", default=str(DEFAULT_DEFS))
    ap.add_argument("--verify", action="store_true")
    args = ap.parse_args()
    if not args.verify:
        generate(Path(args.defs))
    sys.exit(1 if verify(Path(args.defs)) else 0)


