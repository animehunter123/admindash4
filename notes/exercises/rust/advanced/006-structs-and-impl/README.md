
# Rust 006 - Structs & impl Blocks

> Track: Rust · Exercise 6 of 25 · Hints only - no solutions.

## Concept

Structs group named fields; impl blocks attach methods. &self reads, &mut self mutates, Self builds. admindash4's Node, User, and Widget are plain structs like these.

## Task

Define struct Bookmark { title: String, url: String, tags: Vec<String> } with new, host(&self) (return the part of the URL after ://, up to the next / - a rough version counts), and add_tag(&mut self, tag: String).

## Starter snippet

```rust
struct Bookmark { title: String, url: String, tags: Vec<String> }
// TODO: impl Bookmark
```

## Hints

- Construct with field-init shorthand when variable names match fields.
- Methods go in impl Bookmark { ... }; constructors are just associated functions.

## Check yourself

You can create a bookmark, add a tag, and print its host.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


