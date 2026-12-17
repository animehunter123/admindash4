
# 030 — Only One Featured Post

## Concept

A partial unique index enforces uniqueness only over rows matching its WHERE predicate.

## Task

A blog posts table has a featured flag: guarantee at most one featured post per author with a partial unique index, while authors may have unlimited unfeatured posts.

## Starter

```sql
-- posts(id int, author text, featured boolean)
-- TODO: CREATE UNIQUE INDEX ... WHERE featured
-- TODO: INSERT posts incl. one illegal second featured post

```

## Hints

- The index predicate goes after ON posts(author) as WHERE featured.
- Unfeatured rows never enter the index, so they never collide.
- This is a constraint a plain UNIQUE(author, featured) cannot express.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


