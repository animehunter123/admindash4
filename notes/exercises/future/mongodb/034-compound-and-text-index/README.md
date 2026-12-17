
# 034 — Compound and Text Indexes

## Concept

A compound index covers ordered field prefixes; a text index enables $text $search full-text queries over string fields.

## Task

Create two indexes: a compound one on (tree, title) for the sorted tree listing, and a text index on title for search. Then run a $text search for 'rust guide' and a sorted tree query, and note which index each can use.

## Starter

```javascript
// TODO: createIndex({ tree: 1, title: 1 })
// TODO: createIndex({ title: 'text' })
// TODO: find({ $text: { $search: 'rust guide' } })
```

## Hints

- Only ONE text index per collection is allowed — choose its fields wisely.
- $text search matches stems and any of the terms by default; quoting a phrase changes the deal.
- A compound index helps queries using its prefix: tree alone, or tree+title — title alone, not so much.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


