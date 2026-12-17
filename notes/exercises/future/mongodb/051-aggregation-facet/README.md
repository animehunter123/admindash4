
# 051 — One Aggregation, Three Answers

## Concept

$facet runs several independent aggregation sub-pipelines over the same input documents in one stage.

## Task

A bookmark search page needs the results, the total hit count and per-tag counts — normally three queries. Build one aggregation using $facet that returns all three at once from the bookmarks collection.

## Starter

```javascript
// bookmarks: { title, url, tags: [], folder }
// TODO: aggregate with $facet: { page: [...], total: [...], byTag: [...] }
```

## Hints

- Each facet gets the same input; facets cannot see each other's output.
- A facet result is always an array, even for counts — unwind or index [0] to taste.
- Classic use: results page + total count + per-tag counts in a single round trip.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


