
# 039 — Associated Types: One Right Answer

## Concept

An associated type (type Item in Iterator) lets each implementor pick exactly one concrete type, unlike a generic parameter which allows many.

## Task

Define a Source trait with an associated type Record and a next_record method, then implement it for a Vec-backed source of bookmarks and a counter source of page numbers. Write a generic drain<S: Source> that collects records into a Vec<S::Record>.

## Starter

```rust
trait Source {
    type Record;
    fn next_record(&mut self) -> Option<Self::Record>;
}
// TODO: VecSource + CounterSource + drain()
```

## Hints

- Inside the impl you write type Record = Node; — one fixed choice per implementor.
- Consumers refer to the type as S::Record in signatures.
- This is exactly why Iterator has type Item instead of being Iterator<T>.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


