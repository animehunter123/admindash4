

#!/usr/bin/env python3
"""Import eudashboard2 data into the admindash4 seed file.

The OTHER import direction: `import_admindash3.py` used to build
the seed from scratch; since v0.0.13 it is a merge tool for a live
data file instead (see notes/importing/IMPORTING.md §1). This
script RE-imports the eudashboard2 side only — use it when the
eudashboard2 seeds changed (a node added to tree.json, a post edited,
a widget fixed) and you want those changes in admindash4.json
WITHOUT losing the admindash3 parts (ButtonBoard, Admin Bookmarks,
tags, autosort).

Reads:
  - eudashboard2 per-file seeds (REQUIRED): tree.json, config.json,
    posts.json, widgets.json, kanban.json
  - eudashboard2 per-file seeds (OPTIONAL, used when present):
    users.json, domain-users.json, user-prefs.json,
    user-bookmarks.json, ad.json
  - the CURRENT admindash4.json (--base, default
    backend/seed/admindash4.json) as the base: its admindash4-only
    sections are kept verbatim (buttonboard, admin_bookmarks, apps,
    tags, copypasta, remoteshell, and any site keys the eudashboard2
    config does not have, e.g. autosort).

Writes:
  - backend/seed/admindash4.json (the ONLY seed the runtime loads)

Rules (v0.0.3 model — same as the schema migrations in
backend/src/schema.rs, so re-importing and migrating agree):
  - System Bookmarks tree = the eudashboard2 tree ONLY (23 nodes).
    Before the tree is replaced, any Admindash3 ("/") or cp/
    ("http://cp/") nodes still sitting in the BASE tree are rescued
    into Admin Bookmarks (deduped by URL) — a v0.0.2 base file is
    upgraded losslessly instead of dropping them.
  - Admin Bookmarks are NOT touched, except for that rescue and for
    merging a non-empty eudashboard2 user-bookmarks.json (its entries
    keep their owners; deduped by (username, url)).
  - Site = the eudashboard2 config, with site_title forced to
    "admindash4" and base-only keys (autosort) kept.
  - Users: alice is replaced by bob (role "user", password "bob");
    domain_users is copied with alice dropped (bob only).
    (v0.0.3 model, kept deliberately: the shipped seed's login
    users are admin/editor/sas since v0.0.16, so a re-import
    re-adds a `bob` login user — see notes/importing/IMPORTING.md
    §2 "known drift".)
  - v0.0.27 §16: the seed-cleanup marker "example" is carried
    from the base onto rebuilt tree nodes, posts, widgets and
    kanban cards by id — the eudashboard2 sources never carry
    it, and a re-import must not strip it.

Python 3 stdlib only.
"""

import argparse
import copy
import json
import sys
from pathlib import Path

HOME = Path.home()
DEFAULT_EUDASHBOARD_SEED = (
    HOME / "workspace/work/admindash4-baseline-v2/old/eudashboard2/backend/seed"
)
DEFAULT_BASE = HOME / "workspace/work/admindash4/backend/seed/admindash4.json"
DEFAULT_OUT = DEFAULT_BASE

# The two admindash3 navbar links that live in Admin Bookmarks, not
# the tree (v0.0.3). Same pairs as ADMIN_BOOKMARK_TREE_MOVES in
# backend/src/schema.rs — keep them in sync.
ADMIN_BOOKMARK_TREE_MOVES = [("Admindash3", "/"), ("cp/", "http://cp/")]

EXPECTED_TREE_NODES = 23
EXPECTED_POSTS = 1
EXPECTED_WIDGETS = 2
EXPECTED_KANBAN_COLUMNS = 3


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_json_if_present(path):
    """Load a seed file when it exists, else None (optional seeds)."""
    if path.exists():
        return load_json(path)
    return None


def count_nodes(nodes):
    """Count nodes recursively (a node + all of its descendants)."""
    total = 0
    for node in nodes:
        total += 1
        total += count_nodes(node.get("children") or [])
    return total


def strip_schema_version(obj):
    """Return a copy of a dict without its schema_version key."""
    obj = dict(obj)
    obj.pop("schema_version", None)
    return obj


def rescue_admin_bookmarks_from_tree(tree_nodes, admin_bookmarks):
    """Move Admindash3/cp/ nodes out of a (v0.0.2) base tree into
    Admin Bookmarks, deduped by URL. Returns the tree nodes that
    remain (the rescued ones are removed). Mirrors the v2->v3 schema
    migration in backend/src/schema.rs.
    """
    kept = []
    rescued = 0
    for node in tree_nodes:
        pair = (node.get("title"), node.get("url"))
        if pair in ADMIN_BOOKMARK_TREE_MOVES:
            url = node.get("url")
            if not any(b.get("url") == url for b in admin_bookmarks):
                admin_bookmarks.append(
                    {
                        "id": node.get("id") or ("migrated-" + str(node.get("title"))),
                        "username": "admin",
                        "title": node.get("title"),
                        "url": url,
                        "desc": node.get("comments") or "",
                        "tags": node.get("tags") or [],
                        "pinned": False,
                        "updated_at": "",
                        "icon": node.get("icon"),
                        "custom_icon": None,
                    }
                )
            rescued += 1
        else:
            kept.append(node)
    return kept, rescued


def replace_alice_with_bob(users):
    """v0.0.3: the seed user alice is replaced by bob (role "user",
    password "bob"). Returns the new list."""
    users = [u for u in users if u.get("username") != "alice"]
    if not any(u.get("username") == "bob" for u in users):
        users.append({"username": "bob", "password": "bob", "role": "user"})
    return users


# --- "JS demo" navitemjs (v0.0.4) -------------------------------------------
# demojs01 fetches /api/widget/time and shows it in #out. From v0.0.4
# it ALSO logs the fetched server time to the console AND alerts it
# (the alert uses the fetched time, not the browser clock, so the two
# agree) — the same console.log + alert the alert001 widget got in
# v0.0.3. The seed's demojs01 js is byte-identical to the clock001
# widget's js, so the rewrite matches by NODE id, never by js text
# (rewriting by text would change clock001 too). Top-level in the
# seed tree, but the walk is recursive so a nested copy is fixed too.
DEMOJS01_NEW_JS = (
    "const go=document.getElementById('go'),"
    "spin=document.getElementById('spin'),out=document.getElementById('out');"
    "go.onclick=async()=>{spin.hidden=false;out.textContent='...';"
    "try{const r=await fetch('/api/widget/time');const d=await r.json();"
    "console.log('server time:',d.time);"
    "alert('hello the time is '+new Date(d.time).toLocaleTimeString());"
    "out.textContent=JSON.stringify(d,null,2)}"
    "catch(e){out.textContent='error: '+e}finally{spin.hidden=true}};"
)


def rewrite_demojs01(nodes):
    """v0.0.4: give the demojs01 tree node the logging + alerting js."""
    for node in nodes:
        if node.get("id") == "demojs01" and "console.log" not in (node.get("js") or ""):
            node["js"] = DEMOJS01_NEW_JS
        rewrite_demojs01(node.get("children") or [])


def find_node(nodes, node_id):
    """First node with this id, searching recursively, or None."""
    for node in nodes:
        if node.get("id") == node_id:
            return node
        found = find_node(node.get("children") or [], node_id)
        if found is not None:
            return found
    return None



def _tags_by_id(items):
    """{id: [tags]} for a flat list of dicts (posts, widgets)."""
    out = {}
    for it in items or []:
        if isinstance(it, dict) and it.get("id"):
            out[it["id"]] = list(it.get("tags") or [])
    return out


def _tags_by_id_recursive(nodes, out=None):
    """{id: [tags]} for a tree (nodes nest via "children")."""
    if out is None:
        out = {}
    for n in nodes or []:
        if isinstance(n, dict):
            if n.get("id"):
                out[n["id"]] = list(n.get("tags") or [])
            _tags_by_id_recursive(n.get("children"), out)
    return out


def carry_example_tag(tags_by_id, items):
    """v0.0.27 §16: the seed-cleanup marker "example" lives on the
    admindash4 side, not in the eudashboard2 sources — a re-import
    must not strip it from an object that already carries it. Only
    that one marker is carried: any other tag difference is the
    source's truth, and the source wins."""
    for it in items or []:
        if not isinstance(it, dict):
            continue
        if "example" in (tags_by_id.get(it.get("id")) or []):
            tags = list(it.get("tags") or [])
            if "example" not in tags:
                tags.append("example")
            it["tags"] = tags


def carry_example_tag_recursive(tags_by_id, nodes):
    for n in nodes or []:
        if not isinstance(n, dict):
            continue
        carry_example_tag(tags_by_id, [n])
        carry_example_tag_recursive(tags_by_id, n.get("children"))

def main():
    parser = argparse.ArgumentParser(
        description="Re-import eudashboard2 seeds into admindash4.json, keeping the admindash3 parts."
    )
    parser.add_argument("--eudashboard-seed", type=Path, default=DEFAULT_EUDASHBOARD_SEED,
                        help="eudashboard2 backend/seed dir (tree.json etc.)")
    parser.add_argument("--base", type=Path, default=DEFAULT_BASE,
                        help="current admindash4.json to keep the admindash3 sections from")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT,
                        help="output admindash4.json path")
    args = parser.parse_args()

    eu = args.eudashboard_seed
    base_path = args.base
    out = args.out

    if not base_path.exists():
        print(
            f"error: base file {base_path} does not exist.\n"
            "The base must be an existing admindash4.json — use the\n"
            "shipped seed (backend/seed/admindash4.json) or a copy of\n"
            "the live data/admindash4.json.",
            file=sys.stderr,
        )
        return 2

    # --- Load inputs -------------------------------------------------------
    # Required: the five files in notes/importing/examples/eudashboard2/.
    eu_tree = load_json(eu / "tree.json")
    eu_config = load_json(eu / "config.json")
    eu_posts = load_json(eu / "posts.json")
    eu_widgets = load_json(eu / "widgets.json")
    eu_kanban = load_json(eu / "kanban.json")
    # Optional: used when present, base values kept when absent.
    eu_users = load_json_if_present(eu / "users.json")
    eu_domain_users = load_json_if_present(eu / "domain-users.json")
    eu_user_prefs = load_json_if_present(eu / "user-prefs.json")
    eu_user_bookmarks = load_json_if_present(eu / "user-bookmarks.json")
    eu_ad = load_json_if_present(eu / "ad.json")

    base = load_json(base_path)

    # v0.0.27 §16: the base's "example" markers, by id, so the
    # re-imported sections below can keep them (see
    # carry_example_tag — the eudashboard2 sources never carry them).
    base_tree_tags = _tags_by_id_recursive(base.get("tree", {}).get("nodes", []))
    base_admin_tree_tags = _tags_by_id_recursive(base.get("admin_tree", {}).get("nodes", []))
    base_post_tags = _tags_by_id(base.get("posts", {}).get("posts", []))
    base_widget_tags = _tags_by_id(base.get("widgets", {}).get("widgets", []))
    base_card_tags = {}
    for _col in base.get("kanban", {}).get("columns", []):
        base_card_tags.update(_tags_by_id(_col.get("cards", [])))

    # --- Admin Bookmarks: keep the base's, rescue tree nodes --------------
    # Rescue FIRST (the base tree is replaced below, so a v0.0.2 base
    # would otherwise lose its Admindash3/cp/ nodes).
    admin_bookmarks = copy.deepcopy(base.get("admin_bookmarks", {}).get("bookmarks", []))
    # A v0.0.2 base still has the old key; rescue from it the same way.
    if not admin_bookmarks and base.get("user_bookmarks"):
        admin_bookmarks = copy.deepcopy(base["user_bookmarks"].get("bookmarks", []))
    _, rescued = rescue_admin_bookmarks_from_tree(
        copy.deepcopy(base.get("tree", {}).get("nodes", [])), admin_bookmarks
    )

    # A non-empty eudashboard2 user-bookmarks.json merges in, keeping
    # its owners (deduped by (username, url)). The shipped seeds have
    # an empty one, so this is normally a no-op.
    merged_user_bookmarks = 0
    if eu_user_bookmarks:
        for b in eu_user_bookmarks.get("bookmarks", []):
            key = (b.get("username"), b.get("url"))
            if not any(
                (x.get("username"), x.get("url")) == key for x in admin_bookmarks
            ):
                admin_bookmarks.append(copy.deepcopy(b))
                merged_user_bookmarks += 1

    # --- Tree: the eudashboard2 tree ONLY ----------------------------------
    tree_nodes = copy.deepcopy(eu_tree["nodes"])
    rewrite_demojs01(tree_nodes)  # v0.0.4: demojs01 logs + alerts the time
    carry_example_tag_recursive(base_tree_tags, tree_nodes)

    # --- Site --------------------------------------------------------------
    # eudashboard2 config, site_title forced, base-only keys kept
    # (autosort comes from admindash3 system_preferences.json, and the
    # eudashboard2 config has no autosort key at all).
    site = strip_schema_version(eu_config)
    site["site_title"] = "admindash4"
    for key, value in base.get("site", {}).items():
        if key not in site:
            site[key] = copy.deepcopy(value)
    # v0.0.5: the old per-section `*_hidden` flags are dead — the
    # eudashboard2 config still carries them, but the seed must not
    # (visibility lives in `apps[].visibility` now; the v5->v6
    # migration deletes these keys from live files too).
    for _hidden_key in ("links_hidden", "board_hidden", "kanban_hidden", "widgets_hidden",
                        "buttonboard_hidden", "copypasta_hidden", "remoteshell_hidden"):
        site.pop(_hidden_key, None)
    # v0.0.6: the search placeholder default is "Search…" — forced
    # here, NOT inherited from the eudashboard2 config (which still
    # carries the old "Search everything… press / to search"), so a
    # re-import produces the same seed as a fresh install. A live
    # file that still has the old default is migrated by the v6->v7
    # schema step instead (backend/src/schema.rs); a custom
    # placeholder is never touched by either.
    site["search_placeholder"] = "Search…"

    # --- Users ---------------------------------------------------------------
    if eu_users is not None:
        users = replace_alice_with_bob(copy.deepcopy(eu_users["users"]))
    else:
        users = replace_alice_with_bob(
            copy.deepcopy(base.get("users", {}).get("users", []))
        )
    if eu_domain_users is not None:
        domain_users = [u for u in copy.deepcopy(eu_domain_users["domain_users"])
                        if u.get("username") != "alice"]
    else:
        domain_users = [u for u in copy.deepcopy(base.get("domain_users", {}).get("domain_users", []))
                        if u.get("username") != "alice"]

    # --- Widgets (v0.0.3: alert001 does console.log AND alert) -------------
    # Same rewrite as import_admindash3.py — the eudashboard2 seed's
    # alert001 alerts from an inline onclick; the v0.0.3 widget keeps
    # the button but its handler lives in `js` and logs + alerts.
    widgets = copy.deepcopy(eu_widgets["widgets"])
    for w in widgets:
        if w.get("id") == "alert001":
            w["html"] = "<button>Say hello</button>"
            w["js"] = ('document.querySelector("button").addEventListener("click", '
                       'function () { console.log("hello world"); alert("hello world"); });')
    carry_example_tag(base_widget_tags, widgets)
    # Posts + kanban cards: same marker, same rule.
    posts = copy.deepcopy(eu_posts["posts"])
    carry_example_tag(base_post_tags, posts)
    kanban_columns = copy.deepcopy(eu_kanban["columns"])
    for _col in kanban_columns:
        carry_example_tag(base_card_tags, _col.get("cards", []))

    # --- Assemble output (top-level keys in canonical order) -------------
    # Built explicitly (not by mutating a copy of the base) so the key
    # order is always the seed's order, even when the base was a
    # v0.0.2 file whose admin_bookmarks key did not exist yet. Any
    # base key this script does not know about is appended at the end
    # (never dropped silently); the old `user_bookmarks` key is not
    # carried over.
    output = {
        "schema_version": 1,
        "site": site,
        "tree": {"nodes": tree_nodes},
        "buttonboard": copy.deepcopy(base.get("buttonboard", {"groups": []})),
        "posts": {"posts": posts},
        "widgets": {"widgets": widgets},
        "kanban": {"columns": kanban_columns},
        "admin_bookmarks": {"bookmarks": admin_bookmarks},
        "users": {"users": users},
        "domain_users": {"domain_users": domain_users},
        "user_prefs": {"prefs": copy.deepcopy(
            eu_user_prefs["prefs"] if eu_user_prefs is not None
            else base.get("user_prefs", {}).get("prefs", [])
        )},
        "ad": strip_schema_version(eu_ad) if eu_ad is not None else copy.deepcopy(base.get("ad", {})),
        "apps": copy.deepcopy(base.get("apps", [])),
        "tags": copy.deepcopy(base.get("tags", [])),
        "copypasta": copy.deepcopy(base.get("copypasta", {"items": []})),
        "remoteshell": copy.deepcopy(base.get("remoteshell", {"groups": [], "jobs": []})),
    }
    for key, value in base.items():
        if key not in output and key != "user_bookmarks":
            output[key] = copy.deepcopy(value)
    # Kept verbatim from the base: buttonboard, apps, tags, copypasta,
    # remoteshell (and user_prefs / ad when the optional seeds above
    # were absent).

    # --- Assertions (fail loudly) ------------------------------------------
    n_tree_nodes = count_nodes(tree_nodes)
    assert n_tree_nodes == EXPECTED_TREE_NODES, (
        f"tree nodes == {n_tree_nodes}, expected {EXPECTED_TREE_NODES}"
    )
    assert len(output["posts"]["posts"]) == EXPECTED_POSTS, (
        f"posts == {len(output['posts']['posts'])}, expected {EXPECTED_POSTS}"
    )
    assert len(output["widgets"]["widgets"]) == EXPECTED_WIDGETS, (
        f"widgets == {len(output['widgets']['widgets'])}, expected {EXPECTED_WIDGETS}"
    )
    assert len(output["kanban"]["columns"]) == EXPECTED_KANBAN_COLUMNS, (
        f"kanban columns == {len(output['kanban']['columns'])}, expected {EXPECTED_KANBAN_COLUMNS}"
    )
    assert not any(u["username"] == "alice" for u in users), "alice must be gone (v0.0.3)"
    assert any(u["username"] == "bob" for u in users), "bob must replace alice (v0.0.3)"
    assert site["site_title"] == "admindash4", f"site_title == {site['site_title']!r}"
    assert site["search_placeholder"] == "Search…", (
        f"search_placeholder == {site['search_placeholder']!r}, expected 'Search…' (v0.0.6)"
    )
    _demo = find_node(tree_nodes, "demojs01")
    assert _demo is not None, "demojs01 must be in the tree"
    assert "console.log('server time:'" in (_demo.get("js") or ""), "demojs01 must log the time (v0.0.4)"
    assert "alert('hello the time is '" in (_demo.get("js") or ""), "demojs01 must alert the time (v0.0.4)"

    # --- Write output --------------------------------------------------------
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)
        f.write("\n")

    # --- Summary -------------------------------------------------------------
    print(f"wrote {out}")
    print(f"tree: {n_tree_nodes} nodes (eudashboard2 only)")
    print(f"admin_bookmarks: {len(admin_bookmarks)} (rescued from base tree: {rescued}, "
          f"merged from eudashboard2 user-bookmarks: {merged_user_bookmarks})")
    print(f"posts: {len(output['posts']['posts'])}, widgets: {len(output['widgets']['widgets'])}, "
          f"kanban columns: {len(output['kanban']['columns'])}")
    print(f"users: {len(users)} ({', '.join(u['username'] for u in users)}), "
          f"domain_users: {len(domain_users)}")
    print(f"site: title={site['site_title']!r} autosort={site.get('autosort')!r}")
    print(f"kept from base: buttonboard {len(output['buttonboard']['groups'])} groups / "
          f"{sum(len(g['entries']) for g in output['buttonboard']['groups'])} entries, "
          f"tags {output['tags']}, apps {len(output['apps'])}")
    return 0


if __name__ == "__main__":
    sys.exit(main())








