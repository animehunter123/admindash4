
# Maud 023 - Building a Card Component (Board Post)

> Track: Maud · Exercise 23 of 25 · Hints only - no solutions.

## Concept

A board post card combines everything: header with title + pinned badge, body text, tag list, attachment list (files by name), and owner/admin action buttons gated by flags.

## Task

Define a Post<'a> props struct (title, body, tags, files: &[String], pinned, can_edit, can_delete) and fn post_card(Post) -> Markup: pinned badge @if pinned, tags via badge(), files as a ul of names, Edit @if can_edit, Delete @if can_delete.

## Starter snippet

```rust
use maud::{html, Markup};
struct Post<'a> { title: &'a str, body: &'a str, tags: &'a [String], files: &'a [String], pinned: bool, can_edit: bool, can_delete: bool }
// TODO: post_card
```

## Hints

- Files are names (text) - splice escaped; note why raw names must not build markup.
- Order the @ifs so the common case reads first.

## Check yourself

Card shows/hides badge and buttons exactly per flags; files list renders.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


