

#!/usr/bin/env python3
"""Merge admindash3 data into a LIVE admindash4 data file.



@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
@@@@@@@@@@@ I USUALLY JUST GRAB THE JSONS FROM ADMINDASH3 VIA:
scp root@admindash3:/opt/admindash3/app/*.json .
@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@

The workflow (v0.0.13, target changed in v0.0.14 — this script
used to BUILD the seed from a
baseline checkout; that job is done and the seed is committed, so
the script is now the merge tool Lock actually runs):

    # on the admindash3 server, copy the JSON files down:
    scp root@admindash3:/opt/admindash3/app/*.json ./

    # then merge them into the running admindash4 data file:
    python3 scripts/import_admindash3.py --from . --data data/admindash4.json

Inputs (in the --from directory):
  - data_buttons.v3.json   REQUIRED. The admindash3 groups/buttons.
                           Merged into the data file's
                           `tree.nodes` — the normal Bookmarks
                           tree (v0.0.37: the default changed from
                           the Administrative tree, so imported
                           bookmarks are immediately searchable in
                           the default bookmarks; pass
                           --target admin_tree to import into the
                           Administrative tree instead, as
                           v0.0.14–v0.0.36 did). Each group becomes a
                           folder node and each button a child node
                           (title / url / tags / comments / secret —
                           the same fields a tree link carries).
                           Groups and entries are matched by title:
                           new ones are appended, existing ones
                           updated in place, identical ones left
                           alone (so re-running is a no-op). If the
                           data file still has a legacy `buttonboard`
                           section (the new build has not booted on
                           it yet), it is converted to `admin_tree`
                           first, exactly like the app's own v8 -> v9
                           schema step, and removed.
  - data_tags.json         Optional. A list like ["#rust", ...].
                           Union-merged into the data file's `tags`
                           (existing order first, then new tags in
                           file order), together with any #hashtags
                           found in the buttons file.
  - system_preferences.json Optional. {"autosort": true} — applied
                           to `site.autosort`.
  - data_navbar.v2.json    NOT imported any more (the admindash3
                           navbar became Admin Bookmarks back in
                           v0.0.3 and that move is complete). If the
                           file is present it is noted and skipped.

Safety:
  - The data file is backed up first, next to itself:
    admindash4.json.bak-YYYYmmdd-HHMMSS (skipped with --dry-run).
  - The write is atomic (temp file + rename), the JSON is
    re-parsed after writing, and every OTHER section of the file
    is carried through untouched — key order included.
  - If nothing would change, nothing is written (and no backup
    is made).
  - --dry-run prints exactly what would change and writes nothing.

Python 3 stdlib only.

NOTE ON SECRETS: the admindash3 `secrets` values are imported
verbatim into the Administrative tree nodes' `secret` field,
exactly as admindash3 stored them. If the source files contain
real passwords, they land in the admindash4 data file (and its
backups) — treat both accordingly.
"""

import argparse
import json
import os
import sys
import tempfile
from datetime import datetime
from pathlib import Path


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def new_node_id():
    """Mirror of the app's model::new_id (8 hex chars of a uuid4)."""
    import uuid
    return uuid.uuid4().hex[:8]


def convert_entry(title, value):
    """One admindash3 button -> one tree child node.

    Same conversion the seed build used, in tree-node shape
    (v0.0.14): an entry whose value is "" is a divider node; tags
    are the whitespace-split tokens of "hashtags" with the leading
    '#' stripped. Empty fields are OMITTED (the app's Node type
    defaults them), so a converted node carries only what it has.
    """
    if value == "":
        return {"id": new_node_id(), "title": title, "kind": "divider"}
    if not isinstance(value, dict):
        raise ValueError(f"button {title!r}: expected an object or \"\", got {type(value).__name__}")
    tags = []
    for token in (value.get("hashtags") or "").split():
        tags.append(token[1:] if token.startswith("#") else token)
    node = {"id": new_node_id(), "title": title}
    if value.get("url"):
        node["url"] = value["url"]
    if tags:
        node["tags"] = tags
    if value.get("comments"):
        node["comments"] = value["comments"]
    # admindash3 secrets, imported verbatim (see header note).
    if value.get("secrets"):
        node["secret"] = value["secrets"]
    return node


def node_fields_match(old, new):
    """Compare a stored node with a freshly converted one on the
    fields the import owns (id and children are not compared)."""
    keys = ("title", "kind", "url", "tags", "comments", "secret")
    return all(old.get(k) == new.get(k) for k in keys)


def convert_buttonboard_section(data, stats):
    """A pre-v0.0.14 data file: convert `buttonboard` to
    `admin_tree` in place (the app's schema v8 -> v9 step, mirrored;
    this legacy conversion is unrelated to the --target choice)
    and drop the old key. No-op when there is no buttonboard section,
    or when an admin_tree with nodes already exists (the old key is
    still dropped, like the app's step does)."""
    bb = data.pop("buttonboard", None)
    if bb is None:
        return
    stats["buttonboard_converted"] = True
    existing = data.get("admin_tree", {}).get("nodes") or []
    if existing:
        return
    nodes = []
    for g in bb.get("groups", []):
        children = []
        for e in g.get("entries", []):
            n = {"id": new_node_id(), "title": e.get("title", "")}
            if e.get("kind") == "divider":
                n["kind"] = "divider"
            else:
                if e.get("url"):
                    n["url"] = e["url"]
                if e.get("tags"):
                    n["tags"] = e["tags"]
                if e.get("comments"):
                    n["comments"] = e["comments"]
                if e.get("secret"):
                    n["secret"] = e["secret"]
            children.append(n)
        nodes.append({"id": new_node_id(), "title": g.get("title", ""), "children": children})
    data["admin_tree"] = {"nodes": nodes}


def hashtag_tokens(buttons_data):
    """Every #hashtag in the buttons file, WITH '#', first-seen order."""
    out = []
    for entries in buttons_data.values():
        if not isinstance(entries, dict):
            continue
        for value in entries.values():
            if not isinstance(value, dict):
                continue
            for token in (value.get("hashtags") or "").split():
                tag = token if token.startswith("#") else "#" + token
                if tag not in out:
                    out.append(tag)
    return out


def merge_tree(data, buttons_data, stats, target="tree"):
    """Merge the v3 groups into data[target]["nodes"].

    Default target is "tree" since v0.0.37 — the normal Bookmarks
    tree, so imported bookmarks are searchable in the default
    search scope straight away. "admin_tree" (the Administrative
    tree) was the v0.0.14–v0.0.36 default and remains available
    via --target admin_tree. Groups are root folder nodes matched
    by title, buttons are their child nodes matched by title
    (dividers match by kind, in order)."""
    convert_buttonboard_section(data, stats)
    tree = data.setdefault(target, {"nodes": []})
    roots = tree.setdefault("nodes", [])
    by_title = {g.get("title"): g for g in roots if isinstance(g, dict)}
    for group_title, entries in buttons_data.items():
        if not isinstance(entries, dict):
            raise ValueError(f"group {group_title!r}: expected an object of buttons")
        group = by_title.get(group_title)
        if group is None:
            group = {"id": new_node_id(), "title": group_title, "children": []}
            roots.append(group)
            by_title[group_title] = group
            stats["groups_added"] += 1
        else:
            stats["groups_merged"] += 1
        children = group.setdefault("children", [])
        by_entry = {}
        dividers = []
        for e in children:
            if not isinstance(e, dict):
                continue
            if e.get("kind") == "divider":
                dividers.append(e)
            else:
                by_entry[e.get("title")] = e
        for title, value in entries.items():
            new_node = convert_entry(title, value)
            if new_node.get("kind") == "divider":
                if dividers:
                    dividers.pop(0)
                    stats["entries_unchanged"] += 1
                else:
                    children.append(new_node)
                    stats["entries_added"] += 1
                continue
            old = by_entry.get(title)
            if old is None:
                children.append(new_node)
                by_entry[title] = new_node
                stats["entries_added"] += 1
            elif not node_fields_match(old, new_node):
                keep_id = old.get("id")
                # v0.0.27: tags are UNIONED, not replaced. The live
                # file can carry tags the source never had — notably
                # "example" (the §16 seed-cleanup marker) — and a
                # wholesale replace would silently strip them on
                # every re-import. Source tags come first, then any
                # existing tags the source does not know about.
                keep_tags = list(old.get("tags") or [])
                for k in ("kind", "url", "tags", "comments", "secret"):
                    old.pop(k, None)
                for k, v in new_node.items():
                    if k != "id":
                        old[k] = v
                merged_tags = list(old.get("tags") or [])
                for t in keep_tags:
                    if t not in merged_tags:
                        merged_tags.append(t)
                if merged_tags:
                    old["tags"] = merged_tags
                if keep_id:
                    old["id"] = keep_id
                stats["entries_updated"] += 1
            else:
                stats["entries_unchanged"] += 1


def merge_tags(data, tags_file_values, buttons_data, stats):
    """Union-merge into data["tags"]: existing order, then the
    tags file's order, then hashtags first seen in the buttons."""
    tags = data.setdefault("tags", [])
    for candidate in list(tags_file_values) + hashtag_tokens(buttons_data):
        if candidate not in tags:
            tags.append(candidate)
            stats["tags_added"] += 1


def main():
    parser = argparse.ArgumentParser(
        description="Merge admindash3 JSON files into a live admindash4 data file."
    )
    parser.add_argument(
        "--from", dest="src", type=Path, default=Path("."),
        help="directory holding the scp'd admindash3 files (default: current directory)",
    )
    parser.add_argument(
        "--data", type=Path, default=Path("data/admindash4.json"),
        help="the admindash4 data file to merge into (default: data/admindash4.json)",
    )
    parser.add_argument(
        "--target", choices=["tree", "admin_tree"], default="tree",
        help="target bookmark tree to import into (default: tree = the normal "
        "Bookmarks tree, public and searchable by default; admin_tree = the "
        "Administrative tree, the pre-v0.0.37 default)",
    )
    parser.add_argument(
        "--dry-run", action="store_true",
        help="print what would change; write nothing, make no backup",
    )
    args = parser.parse_args()

    src = args.src
    buttons_path = src / "data_buttons.v3.json"
    if not buttons_path.exists():
        print(f"error: {buttons_path} not found — scp the admindash3 files first:\n"
              f"  scp root@admindash3:/opt/admindash3/app/*.json {src}/", file=sys.stderr)
        return 1
    if not args.data.exists():
        print(f"error: data file {args.data} not found — pass --data with the path to "
              f"your admindash4.json (the DATA_DIR of the running app).", file=sys.stderr)
        return 1

    buttons_data = load_json(buttons_path)
    if not isinstance(buttons_data, dict):
        print(f"error: {buttons_path} should be a JSON object of groups", file=sys.stderr)
        return 1
    tags_values = []
    if (src / "data_tags.json").exists():
        tags_values = load_json(src / "data_tags.json")
        if not isinstance(tags_values, list):
            print("error: data_tags.json should be a JSON list", file=sys.stderr)
            return 1
    sys_prefs = None
    if (src / "system_preferences.json").exists():
        sys_prefs = load_json(src / "system_preferences.json")
    if (src / "data_navbar.v2.json").exists():
        print("note: data_navbar.v2.json present — not imported (see header).")

    data = load_json(args.data)
    if not isinstance(data, dict):
        print(f"error: {args.data} should contain a JSON object", file=sys.stderr)
        return 1

    stats = {"groups_added": 0, "groups_merged": 0, "entries_added": 0,
             "entries_updated": 0, "entries_unchanged": 0, "tags_added": 0,
             "buttonboard_converted": False}
    merge_tree(data, buttons_data, stats, target=args.target)
    merge_tags(data, tags_values, buttons_data, stats)
    autosort_note = None
    if sys_prefs is not None and "autosort" in sys_prefs:
        site = data.setdefault("site", {})
        old = site.get("autosort")
        if old != sys_prefs["autosort"]:
            site["autosort"] = sys_prefs["autosort"]
            autosort_note = f"site.autosort: {old!r} -> {sys_prefs['autosort']!r}"
        else:
            autosort_note = f"site.autosort: already {old!r}"

    changed = (stats["groups_added"] or stats["entries_added"] or stats["entries_updated"]
               or stats["tags_added"] or stats["buttonboard_converted"]
               or (autosort_note and "->" in autosort_note))
    if stats["buttonboard_converted"]:
        print("legacy buttonboard section converted to admin_tree (and removed)")
    tree_label = "bookmarks tree (tree)" if args.target == "tree" else "administrative tree (admin_tree)"
    print(f"{tree_label}: {stats['groups_added']} group(s) added, {stats['groups_merged']} merged; "
          f"{stats['entries_added']} entries added, {stats['entries_updated']} updated, "
          f"{stats['entries_unchanged']} unchanged")
    print(f"tags: {stats['tags_added']} added ({len(data.get('tags', []))} total)")
    if autosort_note:
        print(autosort_note)

    if not changed:
        print("nothing to change — the data file already has all of it.")
        return 0
    if args.dry_run:
        print("dry run — nothing written.")
        return 0

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = args.data.with_name(args.data.name + f".bak-{stamp}")
    backup.write_bytes(args.data.read_bytes())
    print(f"backup: {backup}")

    # Atomic write: temp file in the same directory, then rename.
    fd, tmp = tempfile.mkstemp(dir=str(args.data.parent), prefix=args.data.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write("\n")
        os.replace(tmp, args.data)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    # Re-parse what landed on disk, so a bad write is caught here,
    # not by the running server.
    load_json(args.data)
    print(f"wrote {args.data}")
    return 0


if __name__ == "__main__":
    sys.exit(main())






