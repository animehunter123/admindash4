
# 048 — The Great Bookmark Tree Verdict

## Concept

Choosing embed vs reference depends on access patterns: read shape, growth bounds, update granularity and duplication tolerance.

## Task

No code queries this time — build both designs' data from the previous two exercises and write a comparison script that measures: documents fetched to render the tree, updates needed to rename a folder, and what happens when one link must appear in TWO trees. End with a verdict comment: which design for admindash's navbar, and why.

## Starter

```javascript
// TODO: counts from exercises 46 and 47 designs
// verdict: ... (a paragraph in comments, defended with your measurements)
```

## Hints

- The two-trees-one-link case forces duplication in the embedded design and is free with references — weigh how real that case is for admindash (check the Administrative tree).
- Data that is read together and rarely changes votes embed; data that grows unboundedly votes reference.
- Hybrid is a legitimate verdict: embed the small stable tree, reference the big churning one — if you can defend the boundary.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


