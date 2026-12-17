
# 025 — Deep $set and $setOnInsert

## Concept

$set with dot paths writes nested fields; $setOnInsert applies values only when an upsert inserts a new document.

## Task

Update a bookmark's meta.addedBy through a dot path without replacing the whole meta object. Then prepare an upsert (next exercises make it real) whose $setOnInsert stamps createdAt — and explain in a comment why createdAt must never be a plain $set.

## Starter

```javascript
// TODO: updateOne({ _id }, { $set: { 'meta.addedBy': 'sas' } })
// TODO: the upsert update doc with $set and $setOnInsert side by side
```

## Hints

- Setting 'meta' wholesale would evict meta.source; the dot path is a scalpel, replacing is a bulldozer.
- $setOnInsert is ignored when the operation matches an existing document.
- Dot paths create intermediate objects as needed — within reason.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


