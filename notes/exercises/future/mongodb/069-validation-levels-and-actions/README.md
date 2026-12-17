
# 069 — Validation, Rolled Out Gently

## Concept

validationLevel and validationAction control which operations get checked and whether violations error or just warn.

## Task

You cannot break the existing app while rolling out validation. Apply your $jsonSchema validator to a live collection using collMod with warn action and moderate level, insert an invalid document (it should pass but be logged), then tighten to error and strict once the logs are clean — documenting what each combination did.

## Starter

```javascript
// existing bookmarks collection, some legacy invalid docs
// TODO: collMod to add the validator with moderate + warn
// TODO: insert an invalid doc (watch the log), update a valid doc badly
```

## Hints

- validationAction: 'warn' logs violations but lets them through — the gentle rollout mode.
- validationLevel: 'moderate' checks inserts and updates to already-valid documents, leaving legacy invalid ones alone until touched.
- Change both live with the collMod command, no rebuild needed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


