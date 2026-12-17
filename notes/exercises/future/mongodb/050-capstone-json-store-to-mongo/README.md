
# 050 — Capstone: admindash's JSON, Mongo-Shaped

## Concept

The full arc: import the JSON bookmark store into MongoDB with a chosen schema design, indexes and a verification pass.

## Task

Assemble the track: write an importer that reads admindash's JSON data shape (trees of nested folders/links with tags), stores it using the design you defended in exercise 48, creates the unique-url and tree/title indexes, and prints a reconciliation census (trees, nodes, distinct tags) computed from BOTH the JSON and Mongo. Finish with a NOTES comment: where Mongo felt easier than the JSON file, and where you missed SQL's guardrails.

## Starter

```javascript
// TODO: read JSON -> choose design -> insert -> createIndex x2
// TODO: census from JSON vs census via aggregation, compared line by line
```

## Hints

- Reuse the recursive-walk thinking from embedding/referencing exercises — the importer is one of those two shapes wearing a trench coat.
- Distinct tags in Mongo is one distinct() or $unwind+$group away; in JSON it was a Set — compare honestly.
- The census comparison is the deliverable's conscience: do not declare victory on a mismatch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


