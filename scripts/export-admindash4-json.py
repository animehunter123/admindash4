#!/usr/bin/env python3
"""Export a redacted skeleton of admindash4 data, safe to share.

v0.0.67 (item 4). You have a data file that will not load, or an
old backup you want compared with a new one, and you want to show
somebody the SHAPE of it without showing them your bookmarks,
passwords, URLs, usernames or anything else in it. This script
reads the dataset and writes the same skeleton with every value
replaced by a random UUID:

    python3 scripts/export-admindash4-json.py --data ../data/admindash4.json

That writes /tmp/admindash4-cleaned.json (use --out to put it
somewhere else). It also reads the SQLite storage file directly:

    python3 scripts/export-admindash4-json.py --data ../data/admindash4.sqlite3

What survives, on purpose:
  * every key, the nesting, and every array's length — the shape
    is the whole point, so two exports from two versions diff
    cleanly and show exactly which fields appeared or vanished;
  * the top-level "schema_version" number, unchanged, so you can
    tell at a glance which schema an old file is;
  * empty strings ("") and nulls — they carry no information, and
    "this field was empty" versus "this field was set" is often
    the bug you are debugging;
  * EQUALITY: the same original value always becomes the same
    UUID within one run. If a node's id and another field point
    at it, they still match in the export, so references can be
    followed while debugging. (The UUIDs are freshly random each
    run, so exports from two runs cannot be matched up value by
    value.) If even equality is too much to reveal, pass --unique
    and every single value gets its own UUID.

What does NOT survive: every other value — names, titles,
passwords, URLs, usernames, timestamps, numbers, booleans, widget
code, message text, all of it becomes a UUID string.

History: if a history/ folder sits next to the data file (the
server's snapshots), each snapshot JSON in it is skeletonised the
same way and added under one extra top-level key,
"_export_history_skeletons" (snapshot filenames are replaced by
UUIDs too — a filename can contain a label). Pass --no-history to
leave history out. The dataset itself is never modified; the
script only reads.

One honest limit: KEYS are kept as they are, because the keys are
the shape. In a normal admindash4 file keys are field names
("title", "url", ...), never your data. If you hand-edited extra
keys into the file with personal text in the key itself, check
the export before sharing it.

No dependencies: Python 3.8+ standard library only (sqlite3 is
built in). Run with --help for the options.
"""

import argparse
import json
import sqlite3
import sys
import uuid
from pathlib import Path


class Redactor:
    """Replace scalar values with UUIDs (same value -> same UUID,
    unless unique=True)."""

    def __init__(self, unique=False):
        self.unique = unique
        self.seen = {}

    def scalar(self, value):
        # Empty string and null carry no information and say
        # something useful about the shape; keep them.
        if value is None or value == "":
            return value
        if self.unique:
            return str(uuid.uuid4())
        # Key the cache by (type, value) so True and 1 (equal in
        # Python) do not collapse into one UUID.
        key = (type(value).__name__, value)
        if key not in self.seen:
            self.seen[key] = str(uuid.uuid4())
        return self.seen[key]

    def walk(self, value, top_level=False):
        if isinstance(value, dict):
            out = {}
            for k, v in value.items():
                if top_level and k == "schema_version":
                    # The one value kept recognisable, by design:
                    # which schema is this file?
                    out[k] = v
                else:
                    out[k] = self.walk(v)
            return out
        if isinstance(value, list):
            return [self.walk(v) for v in value]
        return self.scalar(value)


def load_json_dataset(path):
    text = path.read_text(encoding="utf-8")
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("top level is not a JSON object — is this an admindash4 data file?")
    return data


def load_sqlite_dataset(path):
    # Read-only connection: never create or modify the database.
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        rows = conn.execute(
            "SELECT name, json FROM sections ORDER BY position"
        ).fetchall()
    except sqlite3.Error as e:
        raise ValueError(
            f"could not read the sections table ({e}) — is this an "
            "admindash4.sqlite3 file?"
        ) from e
    finally:
        conn.close()
    if not rows:
        raise ValueError("the sections table is empty — not a usable admindash4 database")
    data = {}
    for name, section_json in rows:
        data[name] = json.loads(section_json)
    return data


def load_dataset(path):
    # Sniff the SQLite magic header rather than trusting the
    # filename, so a renamed copy still reads correctly.
    with path.open("rb") as f:
        magic = f.read(16)
    if magic.startswith(b"SQLite format 3"):
        return load_sqlite_dataset(path), "sqlite3"
    return load_json_dataset(path), "json"


def history_skeletons(data_path, redactor):
    """Skeletonise history/*.json next to the data file, if any.
    Returns (dict or None, count, skipped)."""
    hist_dir = data_path.parent / "history"
    if not hist_dir.is_dir():
        return None, 0, 0
    out = {}
    skipped = 0
    for snap in sorted(hist_dir.glob("*.json")):
        try:
            value = json.loads(snap.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            skipped += 1
            continue
        # Filename replaced too: it can carry a human label.
        out[str(uuid.uuid4())] = redactor.walk(value, top_level=isinstance(value, dict))
    if not out:
        return None, 0, skipped
    return out, len(out), skipped


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Write a redacted skeleton of admindash4 data "
        "(every value replaced by a UUID, shape and schema_version kept).",
        epilog="Example: python3 scripts/export-admindash4-json.py "
        "--data ../data/admindash4.json   ->  /tmp/admindash4-cleaned.json",
    )
    parser.add_argument(
        "--data",
        required=True,
        help="path to admindash4.json or admindash4.sqlite3",
    )
    parser.add_argument(
        "--out",
        default="/tmp/admindash4-cleaned.json",
        help="where to write the skeleton (default: /tmp/admindash4-cleaned.json)",
    )
    parser.add_argument(
        "--unique",
        action="store_true",
        help="give every value its own UUID, even repeats "
        "(default: the same value becomes the same UUID, so references still match)",
    )
    parser.add_argument(
        "--no-history",
        action="store_true",
        help="do not include skeletons of history/ snapshots next to the data file",
    )
    args = parser.parse_args(argv)

    data_path = Path(args.data)
    if not data_path.is_file():
        print(f"error: no such file: {data_path}", file=sys.stderr)
        return 2
    try:
        data, kind = load_dataset(data_path)
    except (OSError, ValueError) as e:
        print(f"error: could not read {data_path}: {e}", file=sys.stderr)
        return 2

    redactor = Redactor(unique=args.unique)
    cleaned = redactor.walk(data, top_level=True)

    hist_count = hist_skipped = 0
    if not args.no_history:
        skeletons, hist_count, hist_skipped = history_skeletons(data_path, redactor)
        if skeletons is not None:
            cleaned["_export_history_skeletons"] = skeletons

    out_path = Path(args.out)
    try:
        out_path.write_text(
            json.dumps(cleaned, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
    except OSError as e:
        print(f"error: could not write {out_path}: {e}", file=sys.stderr)
        return 2

    schema = data.get("schema_version", "(none found)")
    print(f"read {data_path} ({kind}, schema_version {schema})")
    print(f"wrote {out_path} — every value replaced by a UUID, shape kept")
    if hist_count:
        print(f"included {hist_count} history snapshot skeleton(s) "
              "under _export_history_skeletons")
    if hist_skipped:
        print(f"note: skipped {hist_skipped} unreadable history file(s)")
    print("check it before sharing: keys (field names) are kept on purpose")
    return 0


if __name__ == "__main__":
    sys.exit(main())
