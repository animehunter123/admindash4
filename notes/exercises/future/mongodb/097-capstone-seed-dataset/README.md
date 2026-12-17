
# 097 — Capstone: Seed the Whole App

## Concept

Capstone data build: seed a realistic admindash-shaped dataset — users, folders tree, bookmarks, tags — with relationships intact.

## Task

Create the capstone dataset: a seed script that builds a realistic admindash-in-Mongo dataset — a few users, a three-level folder tree, thirty-plus bookmarks with tags and visit counts — and creates the indexes your earlier work designed. The seed must be re-runnable and print a summary of what it built.

## Starter

```javascript
// seed.js
// TODO: drop + recreate collections; insert users, folder tree, 30+ bookmarks
// TODO: create the indexes from exercises 72/74; print a summary
```

## Hints

- Seed folders first (need their ids), then bookmarks referencing them — the migration code from 84 is reusable.
- Deterministic seed data (fixed titles/urls) beats random for a study dataset — you can reason about expected results.
- Add the indexes the earlier exercises designed: text, folder, TTL where relevant.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


