
# 086 — Project: Bookmark Vault

## Concept

Project combining a struct, a Vec of structs, and a search function returning Option<&Bookmark>.

## Task

Define Bookmark, store four bookmarks in a Vec, write find_by_title that returns Option<&Bookmark>, and print the URL for a hit and a 'not found' line for a miss.

## Starter

```rust
struct Bookmark { title: String, url: String, visits: u32 }
fn find_by_title(vault: &[Bookmark], title: &str) -> Option<&Bookmark> {
    // TODO: loop and return Some(bookmark) on a title match
}
fn main() {}
```

## Hints

- Iterate with for b in vault and compare b.title to the search text.
- Returning the loop variable gives a reference tied to the vault slice.
- Return None after the loop if nothing matched.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


