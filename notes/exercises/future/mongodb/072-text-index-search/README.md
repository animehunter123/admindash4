
# 072 — Text Search, Mongo Style

## Concept

A text index plus the $text query operator performs stemmed, language-aware full-text search over string fields.

## Task

Give Mongo bookmarks the FTS treatment: create a weighted text index over title and notes (title counts five times notes), then run $text searches including a phrase search, and compare against what a regex scan would have found.

## Starter

```javascript
// bookmarks: { title, notes, url }
// TODO: createIndex({ title: 'text', notes: 'text' }, { weights: {...} })
// TODO: find({ $text: { $search: 'rust' } })
```

## Hints

- Only one text index per collection — include every searchable field in it.
- Query shape: { $text: { $search: 'rust error handling' } }; quoted phrases inside the search string work.
- Weights in the index definition make title matches count more than note matches.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


