
# 082 — Tags as a Join Table

## Concept

Many-to-many tags normalize into tags + node_tags tables instead of comma-strings, enabling exact tag queries and renames.

## Task

Replace array tags with a proper model: tags(name unique) and node_tags(node_id, tag_id) with a composite key; then write 'rename a tag everywhere' (one row!), 'links with ALL of two tags' and 'tag cloud with counts'.

## Starter

```sql
-- TODO: CREATE TABLE tags(id, name UNIQUE), node_tags(node_id FK, tag_id FK, PRIMARY KEY(...))
-- TODO: the rename UPDATE, the ALL-tags query, the cloud query

```

## Hints

- Renaming touches one tags row — that is the whole point of normalizing.
- ALL-of-two-tags: filter tag names, GROUP BY node, HAVING COUNT = 2.
- The cloud is tags LEFT JOIN node_tags with COUNT, biggest first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


