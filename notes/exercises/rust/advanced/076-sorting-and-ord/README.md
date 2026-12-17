
# 076 — Sorting with Convictions

## Concept

sort vs sort_unstable, sort_by with Ordering, sort_by_key, and derived Ord (field order matters) cover nearly every ordering need; floats need partial_cmp care.

## Task

Sort a board's posts the admindash way: pinned first, then newest timestamp first, then title A-Z as tiebreak — one sort_by with a chained comparison. Separately sort prices (f64) descending, handling the partial_cmp Option properly instead of unwrapping blindly.

## Starter

```rust
use std::cmp::Ordering;
struct Post { title: String, pinned: bool, ts: u64 }
fn sort_posts(posts: &mut [Post]) {
    // TODO: pinned desc, ts desc, title asc — one comparison chain
}
```

## Hints

- bool sorts false < true; .reverse() on a comparison flips just that key.
- Ordering::then_with chains tiebreaks lazily.
- For f64, partial_cmp returns None only for NaN — decide a policy (treat as greatest) and encode it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


