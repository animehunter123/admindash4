
# 092 — string_agg: Tags on One Line

## Concept

string_agg(expr, sep ORDER BY ...) concatenates grouped values into display strings, the text cousin of array_agg.

## Task

For admindash's board index page, produce one row per bookmark link with its tags rendered as a single comma-separated, alphabetized string — links with no tags showing an empty string, not NULL.

## Starter

```sql
-- nodes(kind='link'), node_tags, tags from earlier
-- TODO: GROUP BY link, string_agg(tag name, ', ' ORDER BY ...), COALESCE
SELECT * FROM nodes LIMIT 3;
```

## Hints

- string_agg ignores NULL inputs, which conveniently skips untagged links after a LEFT JOIN.
- ORDER BY inside the aggregate controls the tag order.
- COALESCE(string_agg(...), '') fixes the all-NULL group.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


