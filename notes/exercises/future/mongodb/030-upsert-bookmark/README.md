
# 030 — Upsert: Insert If Absent, Update If Present

## Concept

updateOne(filter, update, { upsert: true }) inserts a document built from filter equalities plus the update when nothing matches.

## Task

Implement saveBookmarkByUrl: if a bookmark with this URL exists, $set its title; if not, insert it — with createdAt stamped only on insert via $setOnInsert. Call it twice with the same URL and prove there is still exactly one such document.

## Starter

```javascript
async function saveByUrl(col, url, title) {
  // TODO: updateOne({ url }, { $set: { title }, $setOnInsert: { url, createdAt: new Date() } }, { upsert: true })
}
```

## Hints

- Equality fields from the filter are copied into the inserted document automatically; url is in the filter, which is why it may not need repeating — verify what your version does.
- result.upsertedId is non-null exactly when an insert happened.
- A unique index on url (later exercise) is what makes concurrent upserts truly safe.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


