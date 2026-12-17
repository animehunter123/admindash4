
# 089 — Mini-Project: Tag Analytics

## Concept

Mini-project: tag analytics dashboard — aggregation computing per-tag totals, recent growth and co-occurrence.

## Task

Build the analytics behind a tag dashboard: per-tag bookmark counts and average visits, tags added in the last 30 days versus all-time, and the top tag pairs that appear together on the same bookmark. Persist the headline stats with $merge for the dashboard to read.

## Starter

```javascript
// TODO: pipeline 1: per-tag totals + avg visits
// TODO: pipeline 2: tag pairs that co-occur on the same bookmark
// TODO: $merge results into tag_stats
```

## Hints

- Co-occurrence: unwind tags, then unwind again (or $lookup the same doc) and count pairs, excluding self-pairs.
- Recent growth: $match createdAt within 30 days before grouping, compared against all-time counts.
- End the pipeline in $merge (exercise 59) so the dashboard reads precomputed stats.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


