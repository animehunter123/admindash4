
# 062 — Search Results That Show Their Work

## Concept

Flat search results carry their tree breadcrumb as context: each result is title link + breadcrumb trail + matched tags, all escaped, grouped under a results-count heading.

## Task

Render search_results(query, rows: &[FlatRow]) where FlatRow has title, href, breadcrumb, tags: a heading 'N results for “query”' (query escaped — it is the classic reflected-XSS spot), result cards with breadcrumb in muted text, and a 'no results' state suggesting the top 3 tags from the index instead.

## Starter

```rust
use maud::{html, Markup};
struct FlatRow { title: String, href: String, crumb: String, tags: Vec<String> }
fn search_results(q: &str, rows: &[FlatRow], popular_tags: &[String]) -> Markup { todo!() }
```

## Hints

- The count is rows.len() — splice it as a number, pluralize with an @let label.
- Curly quotes around the query are plain text; the query itself still splices escaped.
- No-results suggestions reuse your tag chip markup — pass tags in rather than reaching into globals.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


