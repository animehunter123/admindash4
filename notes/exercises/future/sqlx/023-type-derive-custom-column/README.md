
# 023 — Teaching sqlx a New Type

## Concept

#[derive(sqlx::Type)] with #[sqlx(type_name = ...)] maps a Rust enum onto a Postgres enum type.

## Task

Bookmark visibility deserves better than a magic string: define a Rust enum Visibility { Public, LoggedIn, Admin } backed by a Postgres enum, then use it as a field in a query_as! struct and insert a bookmark with Visibility::Admin.

## Starter

```rust
#[derive(sqlx::Type)]
#[sqlx(type_name = "visibility", rename_all = "snake_case")]
enum Visibility { Public, LoggedIn, Admin }
// TODO: migration SQL for CREATE TYPE, then use Visibility in a query
```

## Hints

- The database type must exist first — a migration with CREATE TYPE is part of the exercise.
- rename_all controls how variant names are spelled in the database.
- The enum also needs Debug/Clone style derives of your own for everyday use; sqlx only adds the database mapping.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


