
# 068 — Empty States That Help

## Concept

A good empty state names what was looked for, explains why it might be empty, and offers the next action — as a reusable component parameterized by context.

## Task

Build empty_state(kind, query: Option<&str>) for three contexts — search (echo query, suggest clearing filters + a link), board (invite first post, button if permitted — take a bool), folder (suggest adding a link). One component, @match on kind, no copy-pasted shells.

## Starter

```rust
use maud::{html, Markup};
enum EmptyKind { Search, Board, Folder }
fn empty_state(kind: EmptyKind, query: Option<&str>, can_post: bool) -> Markup { todo!() }
```

## Hints

- @match kind inside one outer div.empty keeps the shell single-sourced.
- Search echo: query splices escaped — yes, again; it never stops being user input.
- Actions differ per kind; resist adding a generic 'buttons: Markup' until the match feels cramped.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


