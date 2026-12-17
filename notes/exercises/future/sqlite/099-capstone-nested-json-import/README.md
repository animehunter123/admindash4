
# 099 — Capstone: The Nested Import

## Concept

Capstone migration: import a nested JSON bookmark export (folders containing folders containing links) into the tree schema.

## Task

Real exports nest: folders contain folders contain links, three or more levels deep. Import such a nested JSON export into your nodes tree, preserving the hierarchy and order, then verify per-depth counts against the source document. This is the admindash3-to-SQLite import in miniature.

## Starter

```sql
-- nested.json: [{title, children:[{title, url} | {title, children:[...]}]}]
-- TODO: stage with readfile(); walk levels creating folder/link nodes
-- TODO: audit counts per depth vs the JSON
```

## Hints

- Nested JSON needs json_tree or recursive shredding — a flat json_each over the top array is only the first level.
- Carry the parent folder id down as you descend each level of the JSON.
- Wrap the whole import in one transaction and verify with exercise 90's audit queries.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


