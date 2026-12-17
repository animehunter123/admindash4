
# 060 — Roles for the Whole Crew

## Concept

CREATE ROLE ... LOGIN defines who can connect; roles can also be groups that other roles inherit from.

## Task

Create three roles for a pretend admindash deployment — app_read, app_write and one login role per human — granting the group roles to the humans, and list memberships from the catalog.

## Starter

```sql
-- TODO: CREATE ROLE app_read NOLOGIN; app_write NOLOGIN;
-- TODO: CREATE ROLE figa LOGIN; GRANT app_write TO figa;
-- TODO: query pg_roles / pg_auth_members

```

## Hints

- LOGIN is what separates a 'user' from a group role in Postgres.
- GRANT group_role TO member_role confers membership.
- pg_auth_members joins roles to their members.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


