
# 085 — Views: The Dashboard Summary

## Concept

A VIEW stores a query as a virtual table, giving every consumer one agreed definition of a report.

## Task

Create a dashboard_summary view over the admindash model: per tree, counts of folders, links and distinct tags, plus the newest link's title — then query the view itself ordered by link count.

## Starter

```sql
-- nodes(...), node_tags/tags from earlier exercises
-- TODO: CREATE VIEW dashboard_summary AS ...
-- TODO: SELECT * FROM dashboard_summary ORDER BY ...

```

## Hints

- Views store no data; every SELECT re-runs the definition.
- Conditional counts use COUNT(*) FILTER (WHERE kind='link').
- CREATE OR REPLACE VIEW evolves the definition without dropping it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


