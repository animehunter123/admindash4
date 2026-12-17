
# 089 — Mini-Project: Ranking the Results

## Concept

Scoring functions turn matches into rankings: weight title hits over tag hits over breadcrumb hits, then sort by score with deterministic tiebreaks.

## Task

Score search results for a bookmark app: +10 per query word in the title, +5 in tags, +2 in the breadcrumb, exact-title bonus +50. Return results sorted by score descending with title A-Z breaking ties, and unit-test a case where a tag-heavy result must NOT beat a title hit.

## Starter

```rust
fn score(row: &FlatRow, words: &[String]) -> i64 { todo!() }
fn ranked(rows: &[FlatRow], query: &str) -> Vec<(i64, FlatRow)> { todo!() }
```

## Hints

- Normalize case once (lowercase copies) before comparing words.
- sort_by with b.score.cmp(&a.score).then(a.title.cmp(&b.title)) gives the full ordering.
- Cloned FlatRows in results are fine at this scale — note the cost in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


