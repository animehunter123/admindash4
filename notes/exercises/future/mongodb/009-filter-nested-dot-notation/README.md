
# 009 — Dot Notation Treasure Hunt

## Concept

Filters reach into nested subdocuments with dot-notation keys like 'meta.source'.

## Task

Give your bookmarks a nested meta object (source, addedBy). Find all bookmarks where meta.source is 'import' using a single dot-notation filter key — no JavaScript filtering after the fetch allowed; Mongo does the digging.

## Starter

```javascript
// docs look like: { title, meta: { source: 'import', addedBy: 'sas' } }
// TODO: find({ 'meta.source': 'import' })
```

## Hints

- The key must be a quoted string — meta.source as a bare identifier is a syntax error, not a path.
- Dot notation also indexes into arrays by position: 'tags.0'.
- An exact subdocument match { meta: { source: 'import' } } demands the WHOLE subdocument match, field order included — different beast.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


