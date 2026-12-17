
# 076 — Modeling admindash Trees

## Concept

An adjacency-list table (id, parent_id, kind, title, url, position) models both admindash link trees in one table with a tree discriminator.

## Task

Design the Postgres home for admindash's two trees: one nodes table holding folders and links for both 'bookmarks' and 'administrative' trees, with constraints so links must have URLs and folders must not, then seed a small two-tree forest.

## Starter

```sql
-- TODO: CREATE TABLE nodes(id ..., tree text, parent_id ..., kind text, title text, url text, position int)
-- TODO: CHECK constraints for kind/url rules, FK parent_id -> nodes(id)
-- TODO: INSERT a root folder, child folder and two links per tree

```

## Hints

- parent_id REFERENCES nodes(id) makes it self-referencing; roots use NULL.
- CHECK ((kind='link' AND url IS NOT NULL) OR (kind='folder' AND url IS NULL)).
- A (tree, parent_id, position) index serves 'children of X, in order' — the navbar query.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


