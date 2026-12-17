
# 031 — findOneAndUpdate: The Receipt

## Concept

findOneAndUpdate applies an update atomically and returns the document before or after, per returnDocument.

## Task

Build a click-counter endpoint core: findOneAndUpdate that $incs a bookmark's clickCount and returns the document AFTER the update, so the UI can show the fresh count in one round trip. Run it three times and watch the receipts climb.

## Starter

```javascript
// TODO: findOneAndUpdate({ _id }, { $inc: { clickCount: 1 } }, { returnDocument: 'after' })
```

## Hints

- The default returns the BEFORE document — the option name and spelling changed across driver versions; check yours.
- Atomicity means two concurrent calls can never return the same count.
- No match returns null (unless upsert joins the party).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


