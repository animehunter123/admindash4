
# 012 — Exists? And Is It a String?

## Concept

$exists tests whether a field is present at all; $type tests its BSON type.

## Task

Years of sloppy imports left some bookmarks missing their url and some with clickCount stored as a string (a scandal). Write two diagnostic queries: bookmarks with no url field, and bookmarks whose clickCount is a string, ready for a cleanup crew.

## Starter

```javascript
// TODO: find({ url: { $exists: false } })
// TODO: find({ clickCount: { $type: 'string' } })
```

## Hints

- A field set to null EXISTS — $exists:false and { field: null } give different answers.
- $type accepts names like 'string', 'int', 'array', 'objectId' or BSON numbers.
- Documents in one collection may genuinely have different shapes; that is Mongo's blessing and its curse.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


