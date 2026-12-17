
# 035 — Hide the Four-Table Join

## Concept

A view can hide a multi-table JOIN behind one simple name for consumers.

## Task

New team members keep writing the four-table bookmark join wrong. Create a bookmark_overview view that joins bookmarks to their folder name and a comma-joined list of tag names, so a beginner can get the full picture with SELECT * and zero joins.

## Starter

```sql
-- bookmarks + folders + bookmark_tags + tags from earlier exercises
-- TODO: CREATE VIEW bookmark_overview AS ... JOIN ... GROUP_CONCAT(tags)
SELECT * FROM bookmark_overview;
```

## Hints

- Put the JOIN and the friendly column aliases inside the view definition.
- Consumers of the view should not need to know the junction table exists.
- This is the view you will make writable with INSTEAD OF triggers in exercise 40.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


