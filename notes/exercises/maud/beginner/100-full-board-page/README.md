
# 100 — Capstone: The Board Page

## Concept

Final capstone: a whole admindash4-style board page — layout, search form, post list, empty state, and pager.

## Task

Build fn board_page(posts, q, page, total_pages, logged_in) composing layout, the search box echoing q, post cards or an empty state, a New Post button only when logged in, and the pagination footer — the full board, no training wheels.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
struct Post { title: String, author: String, body: String, tags: Vec<String> }
fn board_page(posts: &[Post], q: &str, page: u32, total: u32, logged_in: bool) -> Markup {
    // TODO: compose layout + search + cards/empty + @if new-post + pager
}
```

## Hints

- Every piece already exists in earlier exercises — this is assembly, not invention.
- Build sub-Markups (search, list, pager) first, then splice into the layout body.
- Finish with branch tests: logged-out hides New Post, empty posts show the empty state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


