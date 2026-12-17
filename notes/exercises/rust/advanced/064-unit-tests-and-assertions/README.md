
# 064 — Tests That Actually Test

## Concept

#[cfg(test)] modules with #[test] functions, assert_eq!/assert!/panic expectations, and Result-returning tests keep test code beside the code it guards.

## Task

Take the pagination helper from your notes (or write one: page_slice(items, page, per_page)) and arm it with tests for first page, last partial page, page past the end, per_page of zero, and empty input. Use assert_eq! with a message argument on at least one assertion.

## Starter

```rust
fn page_slice<T>(items: &[T], page: usize, per_page: usize) -> &[T] { todo!() }
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn first_page() { todo!() }
}
```

## Hints

- Decide the contract for per_page = 0 before writing code: empty slice or panic — then test it.
- Slices compare by value with assert_eq! when elements are PartialEq + Debug.
- A test returning Result<(), E> can use ? — handy when setup itself is fallible.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


