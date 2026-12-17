
# 017 — Projections: Packing Light

## Concept

A projection selects which fields come back: inclusion mode { title: 1 } returns only those fields (plus _id unless excluded).

## Task

The navbar needs only title and url for hundreds of bookmarks — stop shipping the whole documents. Query with an inclusion projection of title and url, suppress _id, and print the keys of a returned document to prove how light the luggage is.

## Starter

```javascript
// TODO: find({}, { projection: { title: 1, url: 1, _id: 0 } })
```

## Hints

- In the Node driver, projection is an option on find, not a second argument as in the shell.
- You cannot mix inclusion and exclusion (except for _id) — Mongo will scold you.
- _id is included by default even in inclusion projections; excluding it takes the explicit 0.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


