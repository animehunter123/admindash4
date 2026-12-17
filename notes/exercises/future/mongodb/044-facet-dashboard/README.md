
# 044 — $facet: Many Pipelines, One Trip

## Concept

$facet runs several sub-pipelines over the same input and returns all their results in one document.

## Task

Build the whole admin dashboard in ONE aggregate call: a $facet producing per-tree counts, top-5 tags, and the 3 most recent bookmarks as three named facets. Print the single resulting document and admire the saved round trips.

## Starter

```javascript
// TODO: aggregate([{ $facet: { byTree: [...], topTags: [...], recent: [...] } }])
```

## Hints

- Each facet value is its own mini-pipeline array, reusing the stage skills from earlier exercises.
- Facet sub-pipelines cannot use $facet again — no turtles all the way down.
- The result is an array with one document whose keys are your facet names.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


