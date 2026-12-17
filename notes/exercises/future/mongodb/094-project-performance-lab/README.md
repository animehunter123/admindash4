
# 094 — Performance Lab: Prove the Index

## Concept

Performance lab: find a slow bookmark query with explain, fix it with the right index, prove the improvement in numbers.

## Task

Run a proper performance investigation on a slow compound query (folder + status, newest first): capture baseline executionStats on 20,000 documents, design one compound index to fix it, and present the before/after examined-counts as the lab report.

## Starter

```javascript
// TODO: seed 20k bookmarks; baseline explain for folder+status sorted by createdAt
// TODO: add ONE compound index; explain again; tabulate both runs
```

## Hints

- Generate realistic volume first (10k+ docs via a loop or bulkWrite) — small data hides every sin.
- Work the loop: explain → hypothesis → one index → explain again, recording docsExamined each time.
- Try a compound index matching filter + sort instead of two single indexes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


