
# 100 — Capstone: The Whole Shell

## Concept

Capstone: the complete admindash-style shell — document, dual nav modes, both link trees with permission gating, search, content slot, modals, and toast — as one coherent component family.

## Task

Assemble everything into site_shell(view: &ShellView): full document, top-or-side nav per config, Bookmarks tree always visible, Administrative tree (red-tinted class) only when logged in, per-user 'My Bookmarks' flat list when logged in, search form with scope chip, main content spliced in, plus a login modal and a toast region. Prove with tests: anonymous output contains no 'Administrative', logged-in output does, and both nav modes contain the same Bookmarks markup.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
struct ShellView { logged_in: bool, nav_top: bool, q: String /* TODO: trees, user links, content */ }
fn site_shell(v: &ShellView, content: Markup) -> Markup { todo!() }
```

## Hints

- This is assembly, not invention: every region is an earlier exercise's component called once.
- The Administrative gate is markup absence — the tree data shouldn't even be passed for anonymous views; encode that in ShellView if you can.
- Test the invariant 'same Bookmarks in both modes' by extracting and comparing the tree substring from both renders.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


