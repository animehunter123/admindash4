# Tree export / import zip (v0.0.73)

Manage → tree section: with a tree selected, **Export tree
zip** downloads it and **Import tree zip** opens the import
modal. Both are admin-only.

## Export format

File name: `admindash4-tree-<slug>-YYYYMMDD-HHMMSS.zip`
(slug = the tree name, lowercased, non-alphanumerics folded
to `-`; a name with no ASCII slug exports as `tree`).

Inside the zip:

- `tree.json` — the tree itself:
  ```json
  {
    "format": "admindash4-tree",
    "format_version": 1,
    "schema_version": 36,
    "exported_from_version": "0.0.73",
    "exported_at": "2026-12-16T09:00:00+09:00",
    "tree": {
      "name": "Tree1",
      "icon": "star",
      "admin_only": false,
      "expand_by_default": false,
      "show_in_navbar": true,
      "show_in_buttonboard": true,
      "autosort": true,
      "nodes": [ /* node objects, verbatim */ ]
    }
  }
  ```
  Nodes are exported verbatim — including `secret` fields
  and navitemjs code. Treat an exported zip like a backup:
  it can contain credentials.
- `README.txt` — a short human note saying the same, so
  whoever receives the file knows what it is.

Visibility/autosort switches travel with the file. They are
applied when importing **as a new tree**; importing **over**
a tree keeps the target's switches (see below).

## Import

The modal offers two modes:

- **Import over the selected tree** — replaces that tree's
  *contents* with the file's nodes. The target keeps its
  name, icon and switches unless you tick **Use the file's
  name and icon** (then the file's name must not collide
  with another tree). A confirm modal names the tree being
  replaced before anything happens.
- **Import as a new tree** — a fresh registry entry with
  the file's name (made unique as `Name2`, `Name3`, …
  if taken, the same rule as tree clone), icon and switches.

Both paths are **undoable** from the toast: import-over
restores the old contents (and name/icon), import-as-new
removes the added tree.

Validation is total and happens **before any write** — a
bad file changes nothing and shows a clear error:

- must be a readable zip containing `tree.json`
  (≤ 20 MB uncompressed);
- `format` must be `admindash4-tree`, `format_version` 1;
- `schema_version` must not be newer than this copy
  understands (older is fine);
- tree name 1–80 chars; tree icon must be a valid Lucide
  name or empty.

Sanitising on the way in: every node id is regenerated (no
collisions with existing nodes, ever), nesting is capped
at the usual max depth and node count, invalid node icons
are dropped, custom icons are kept only if they point at
`/uploads/icons/…` without `..`, duplicate `DIVIDERnn`
names are renumbered (the first keeps its number), and
duplicate sibling titles become `Title (copy)` per the
usual duplicate rule. Labelled dividers keep their labels.
