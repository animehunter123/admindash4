
# 022 — Distinct: The Tag Census

## Concept

collection.distinct(field, filter) returns the unique values of a field, unwinding arrays into their elements.

## Task

Produce the definitive list of every tag used anywhere in the bookmarks collection with distinct(), sorted for display. Note with amazement (and a comment) that array fields contribute each element separately — no $unwind ceremony required.

## Starter

```javascript
// TODO: await bookmarks.distinct('tags')
// TODO: sorted print + a distinct('tree') for comparison
```

## Hints

- distinct returns a plain array, not a cursor.
- An optional filter argument narrows which documents contribute values.
- Case variants ('Rust' vs 'rust') are distinct values — the census exposes your normalization sins.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


