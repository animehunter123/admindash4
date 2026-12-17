
# Node fields — hand-editing guide (v0.0.49)

Tree nodes (navbar trees, ButtonBoard, My Bookmarks) stay FLAT in
`data/admindash4.json` — no nested structures were added. To edit an
item by hand, edit these fields in place:

- **Folder**: `"kind": "link"`, NO `url` key, `"icon": "folder"`.
- **URL item**: `"kind": "link"`, a `"url"` string, and NO `icon` key
  (omit it) — unless you deliberately want a custom icon, in which
  case set `"icon"` to a Lucide name (e.g. `"server"`).

The fields a human edits are `title`, `url` (URL items only) and
`icon`. The editor enforces the same shape on save (v0.0.49 item 7):
a folder never carries a `url`; with the icon picker untouched a
folder gets `"folder"` and a URL item gets no icon; a deliberate
manual icon pick in the editor always wins. The v28→v29 schema step
normalizes existing folders to this shape (folders only — URL items
are never rewritten by the migration).


- **Divider**: `"kind": "divider"`, no `url`. Since v0.0.72 the
  editor prefills a hidden name `DIVIDERnn` (next free number in
  that tree/list, shown gray in the form): a `DIVIDER` + digits
  title renders as a plain line with no label everywhere, while
  any other title (e.g. `"Servers"`) renders as a section label
  on the line. Legacy placeholder titles (`"Divider"`, a bare
  rule) also render plain. Hand-editing a divider's `title` to
  `DIVIDER07` hides its label; the next editor add/clone/save
  renumbers around numbers already used in the tree/list.
  Children of a divider stay stored but hidden until it is
  changed back to a folder.

Changing an item's Type in the editor (v0.0.72) warns before
saving and names the impact: children are always kept stored
(hidden only while the item is a divider), a non-URL type
removes the URL, an untouched icon picker resets to the new
type's default, and the launch-widget id / HTML-CSS-JS code
stay stored but inactive under a type that does not use them.
