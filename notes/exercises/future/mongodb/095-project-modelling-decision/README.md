
# 095 — References Versus Embedding: The Decision

## Concept

Data modeling capstone: document the reference-vs-embed decision for the bookmark tree with evidence from both builds.

## Task

Write the modeling decision record for the bookmark tree: references (parentId) versus embedded subtrees, judged against the app's real workload — whole-tree reads, single-link edits, moves, search. Back each claim with something you actually observed in exercises 84, 85 and 92, and end with a recommendation.

## Starter

```javascript
// TODO: a decision doc (comments or markdown): workload, read pattern, write pattern
// TODO: one benchmark-ish observation per model from your earlier builds
```

## Hints

- Revisit your exercise 84 (references) and 85 (embedded) builds — measure tree-read and single-link-update effort in each.
- The honest answer is workload-shaped: read-whole-tree often vs deep-link edits often.
- Include the 16MB limit and $graphLookup availability in the decision table.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


