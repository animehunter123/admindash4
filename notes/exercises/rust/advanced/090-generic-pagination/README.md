
# 090 — Mini-Project: Pagination, Generically

## Concept

A generic paginate<T>(items: &[T], page, per_page) -> Page<T> with total_pages computed by ceiling division serves every list in the app from one implementation.

## Task

Write Page<T> { items: Vec<&T>, page, per_page, total_items, total_pages, has_prev, has_next } and paginate() handling page 0 (clamp or treat as 1 — pick and document), per_page 0 (error or clamp), and pages past the end (empty items, honest totals). Test with both &str and a struct type.

## Starter

```rust
struct Page<'a, T> { items: Vec<&'a T>, page: usize, total_pages: usize, has_next: bool /* TODO: the rest */ }
fn paginate<T>(items: &[T], page: usize, per_page: usize) -> Page<'_, T> { todo!() }
```

## Hints

- total_pages = (total + per_page - 1) / per_page is ceiling division — guard per_page = 0 first.
- saturating_mul / checked arithmetic keeps page * per_page from overflowing in debug builds.
- Returning references avoids cloning the whole collection per page.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


