
# 016 — The Humble Question Mark

## Concept

Appending ? to a column expression in a macro query forces the generated field to Option<T> even when the macro infers non-NULL.

## Task

A LEFT JOIN against the tags table means some bookmarks genuinely have no tag, but the macro — trusting the tags column definition — insists the field is a plain String. Use the ? override so the joined tag field becomes Option<String> and print 'untagged' for the None cases.

## Starter

```rust
async fn demo(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    // TODO: query! a bookmarks LEFT JOIN tags with a ? override on the tag column
    Ok(())
}
```

## Hints

- JOINs are exactly where the macro's per-column inference goes wrong, because it cannot see the outer join.
- The override goes on the joined column's alias in the SELECT list.
- Handle the Option with match or unwrap_or when printing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


