
# 011 — And, Or, and the Awkward Nor

## Concept

$and, $or, $nor and $not combine filter conditions explicitly.

## Task

Find bookmarks that are (in the Bookmarks tree OR tagged 'rust') AND NOT archived. Build it with explicit logical operators even where Mongo's implicit AND could have done part of the job — today we wear the full ceremonial uniform.

## Starter

```javascript
// TODO: find({ $and: [ { $or: [ ... ] }, { archived: { $not: ... } } ] })
// or any equivalent operator arrangement you can defend
```

## Hints

- Separate top-level keys are implicitly ANDed; $and exists for when a key must repeat or clarity demands it.
- $not wraps an operator expression or regex and negates it.
- $nor takes an array and matches documents where NONE of the clauses match.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


