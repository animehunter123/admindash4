
# 030 — try_from: The Bouncer

## Concept

#[sqlx(try_from = "DbType")] converts a database type into your field type with TryFrom, failing the row on bad values.

## Task

Roles are stored as plain text ('admin', 'operator', 'viewer') but your code wants a real Role enum. Store the column as String in the query and use try_from so a row containing 'superuser' fails loudly instead of sneaking past the bouncer.

## Starter

```rust
enum Role { Admin, Operator, Viewer }
impl TryFrom<String> for Role { type Error = String; /* TODO */ }
#[derive(sqlx::FromRow)]
struct User { name: String /* TODO: role field with try_from */ }
```

## Hints

- The attribute names the type as it arrives from the database, before conversion.
- Your TryFrom error type just needs to be an error the decode machinery can carry — a String works.
- Test both doors: a valid role row and the 'superuser' row.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


