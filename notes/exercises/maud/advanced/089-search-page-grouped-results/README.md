
# 089 — Mini-Project: Grouped Search Page

## Concept

Real search pages compose: search form (with scope chip), results grouped by section (Bookmarks / Administrative / Board), each group a headed sub-list reusing the result card.

## Task

Build a full search page: layout, search form with current query + a scope toggle label that turns red-styled (class scope-admin) for the Administrative scope, then results grouped from a Vec<(section_name, Vec<FlatRow>)> with per-group headings and counts, skipping empty groups entirely, plus the no-results-anywhere state.

## Starter

```rust
use maud::{html, Markup};
struct FlatRow { title: String, href: String, crumb: String }
fn search_page(q: &str, scope_admin: bool, groups: &[(&str, Vec<FlatRow>)]) -> Markup { todo!() }
```

## Hints

- Total count = sum of group lens via @let; the global empty state keys off that, not any single group.
- @if !rows.is_empty() around each group's section keeps headings honest.
- Reuse search_results' card markup as a result_row partial — group rendering is just loops around it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


