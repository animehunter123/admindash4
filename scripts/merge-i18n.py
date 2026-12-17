
#!/usr/bin/env python3
"""Merge i18n/frag-*.json into i18n/catalog.json (v0.0.44).

Each fragment is {key: {"en": ..., "ja": ...}} plus an optional
"_gaps" array (reported, not merged). Fails on a key defined
twice with DIFFERENT values (identical duplicates are fine).
Writes the catalog sorted by key, 2-space indent, so diffs stay
readable. Usage: python3 scripts/merge-i18n.py
"""
import glob
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
catalog_path = ROOT / "i18n" / "catalog.json"

# Rebuild from fragments every run: fragments are the sources and
# catalog.json is the generated union — the previous catalog never
# vetoes a fragment edit; conflicts BETWEEN fragments are errors.
catalog = {}
gaps = []
for frag_path in sorted(glob.glob(str(ROOT / "i18n" / "frag-*.json"))):
    frag = json.loads(Path(frag_path).read_text(encoding="utf-8"))
    for key, entry in frag.items():
        if key == "_gaps":
            items = entry if isinstance(entry, list) else [entry]
            for g in items:
                if isinstance(g, dict):
                    gaps.append({"fragment": Path(frag_path).name, **g})
                else:
                    gaps.append({"fragment": Path(frag_path).name, "note": str(g)})
            continue
        if key in catalog and catalog[key] != entry:
            print(f"CONFLICT: {key} in {frag_path} differs from catalog:\n  catalog: {catalog[key]}\n  fragment: {entry}")
            sys.exit(1)
        catalog[key] = entry

catalog_path.write_text(
    json.dumps(catalog, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
    encoding="utf-8",
)
print(f"catalog.json: {len(catalog)} keys")
if gaps:
    print(f"{len(gaps)} gap(s) reported:")
    for g in gaps:
        print(" ", json.dumps(g, ensure_ascii=False))


