
# 029 — replaceOne: Total Makeover

## Concept

replaceOne swaps the entire matched document for a new one, preserving only _id.

## Task

Replace a bookmark document wholesale with a new shape (title, url, tree — tags and meta gone). Fetch before and after, and list what the makeover destroyed. Then write one sentence on when replacement beats $set, and when it is vandalism.

## Starter

```javascript
// TODO: replaceOne({ _id }, { title: '...', url: '...', tree: 'Bookmarks' })
// before/after prints
```

## Hints

- The replacement document cannot contain update operators — it IS the new document.
- A replacement whose _id differs from the matched document's is rejected.
- Fields absent from the replacement cease to exist; $set never has this side effect.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


