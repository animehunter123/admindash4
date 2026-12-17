
# 100 — Capstone Project: Import Tool, admindash Style

## Concept

A production-shaped import tool combines safe loading, backup-first writes, an idempotent keyed merge, a dry-run mode and tests — the full arc of this track in one script.

## Task

Build import_bookmarks.py in the spirit of scripts/import_admindash3.py: it loads a source JSON file of bookmarks and a target data JSON file, merges idempotently by normalized URL into the target's bookmark list, writes a timestamped .bak of the target before saving (unless --dry-run prints the planned changes instead), reports added/updated/skipped counts, handles missing or corrupt files with clear errors, and ships with a short pytest file covering the merge and the dry-run path.

## Starter

```python
import argparse, json, shutil, sys
from pathlib import Path
# TODO: load_json, normalise_url, merge, main with --dry-run
# TODO: companion test file sketch in comments
print('import tool skeleton')
```

## Hints

- Structure it as small pure functions (load, merge, summarise) plus a thin main() — that is what makes it testable.
- Dry-run must compute the same counts as a real run while touching no files, not even the backup.
- Exit non-zero with the error on stderr for corrupt JSON; a traceback is not a user interface.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


