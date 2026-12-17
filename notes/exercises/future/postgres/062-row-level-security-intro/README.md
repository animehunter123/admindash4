
# 062 — Row-Level Security: My Bookmarks Only

## Concept

RLS policies filter rows per role/user automatically once ALTER TABLE ... ENABLE ROW LEVEL SECURITY is set.

## Task

A shared bookmarks table has an owner column: enable RLS and write a policy so each login role sees and edits only rows where owner = current_user, then test as two different roles.

## Starter

```sql
-- bookmarks(id int, owner text, title text)
-- TODO: ENABLE ROW LEVEL SECURITY; CREATE POLICY ... USING (owner = current_user)
-- TODO: SET ROLE to two users and SELECT

```

## Hints

- Table owners bypass RLS unless you also FORCE ROW LEVEL SECURITY.
- USING filters reads; WITH CHECK guards writes — one policy can carry both.
- Test as a non-owner role or you will think it does nothing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


