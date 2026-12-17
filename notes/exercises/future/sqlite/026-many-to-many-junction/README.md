
# 026 — The Junction Table Social Club

## Concept

A many-to-many relationship is modeled with a junction table holding two foreign keys.

## Task

Bookmarks and tags refuse to live in one table without duplicating everything. Build bookmarks, tags and the junction between them with cascading foreign keys on both sides, tag one bookmark with three tags, and query the bookmark's tag list in one SELECT.

## Starter

```sql
-- TODO: bookmarks(id, url, title)
-- TODO: tags(id, name UNIQUE)
-- TODO: junction with two FKs + composite PK
-- TODO: JOIN all three to list one bookmark's tags
```

## Hints

- Deleting a bookmark should cascade-delete its junction rows, not its tags.
- The read query joins junction to tags on tag_id and filters by bookmark.
- GROUP_CONCAT can flatten the tag list into one row per bookmark.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


