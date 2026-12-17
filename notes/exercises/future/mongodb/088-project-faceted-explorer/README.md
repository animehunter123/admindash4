
# 088 — Mini-Project: Faceted Explorer

## Concept

Mini-project: faceted bookmark explorer — $facet over a text search returning page, total and per-tag/per-folder counts.

## Task

Build the search backend for a bookmark explorer UI in a single aggregation: text-match the query, then facet into the result page (score-sorted), the total count, and per-tag and per-folder breakdowns for the filter sidebar. Test it with a query that matches across several folders and tags.

## Starter

```javascript
// GET-style function searchBookmarks(q) -> { page, total, byTag, byFolder }
// TODO: $match $text, $facet { page: [sort by score, limit], total, byTag, byFolder }
```

## Hints

- Combine exercises 51, 72 and 73: $match with $text first, then $facet.
- textScore sorting must happen inside the page facet.
- One aggregation call powers the whole search UI — that is the design goal.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


