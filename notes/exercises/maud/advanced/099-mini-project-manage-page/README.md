
# 099 — Mini-Project: The Manage Page

## Concept

An admin manage page is many small forms pretending to be one page: sections for pages/visibility, trees, users, and backups — each independently submittable, none sharing a form element.

## Task

Compose a Manage page: Page & sections (reuse draggable rows), a tree-editor section linking to both trees (Bookmarks / Administrative tabs), a backup section (Download backup link + restore file-upload form), and a resets section whose three buttons each open a confirm modal. Anchor-link nav at top jumps to each section id.

## Starter

```rust
use maud::{html, Markup};
fn manage_page(/* sections' data */) -> Markup {
    html! { // TODO: nav.manage-nav + section#pages + section#trees + section#backup + section#resets
    }
}
```

## Hints

- Forms must never nest — section boundaries are form boundaries; check your structure twice.
- Anchor nav: href="#backup" matching id="backup" on the section — test the pairing by string search.
- Restore upload form needs enctype="multipart/form-data" — the one form attribute everyone forgets.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


