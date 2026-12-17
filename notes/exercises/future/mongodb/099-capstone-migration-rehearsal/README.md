
# 099 — Capstone: Migration Rehearsal

## Concept

Capstone migration rehearsal: full JSON-to-Mongo import of a nested admindash export with validation, upserts and audit — the production run, practiced.

## Task

Rehearse the full production migration end-to-end: nested JSON export in, validated idempotent upserts into the tree model, dead-letter quarantine for the rejects, and a final audit report — run twice against a scratch database to prove the second run is a no-op. This script is the one you would trust at 2am.

## Starter

```javascript
// migrate.js — stages: shape -> folders -> upsert bookmarks -> audit
// TODO: run against the scratch database; run AGAIN (idempotency check)
// TODO: print the audit report
```

## Hints

- Compose 83 (shape), 84 (tree), 86 (idempotent upserts), 87 (audit) and 93 (dead letters) into one script with stages logged.
- Run it against a copy of the target database first; the rehearsal is the deliverable.
- Stage logging with counts per stage makes the 2am real run debuggable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


