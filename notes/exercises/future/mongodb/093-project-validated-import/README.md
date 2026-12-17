
# 093 — Mini-Project: The Validated Import

## Concept

Mini-project: validated import — a $jsonSchema-guarded collection as the migration target, with rejects routed to a dead-letter collection.

## Task

Harden the JSON migration: import into a schema-validated bookmarks collection, catching each rejected document into a dead-letter collection with the reason it failed, and finish with a report — accepted count, rejected count, and the top rejection reasons. Dirty source data must never stop the import or sneak through.

## Starter

```javascript
// TODO: bookmarks collection with the exercise-68 validator
// TODO: import shaped docs (83) unordered; catch failures into dead_letter with reasons
```

## Hints

- Exercises 68 and 83 combine: validate in the database, quarantine in code by catching write errors per document.
- insertMany with ordered: false surfaces per-document failures without stopping the batch.
- Report accepted versus rejected counts with the failing rule for each reject.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


