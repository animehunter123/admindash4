
# 071 — Safe Wrappers Around Sharp Edges

## Concept

The standard pattern for unsafe is a safe API whose implementation uses unsafe internally — like split_at_mut — where the wrapper's logic proves the invariants.

## Task

Implement your own split_at_mut(xs: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) using as_mut_ptr and slice::from_raw_parts_mut, first writing the safe version that fails to compile with two mutable borrows, so you feel exactly why the unsafe version exists.

## Starter

```rust
fn my_split_at_mut(xs: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) {
    let len = xs.len();
    let ptr = xs.as_mut_ptr();
    // SAFETY: TODO — argue non-overlap, bounds, alignment, then build both slices
    todo!()
}
```

## Hints

- Assert mid <= len before touching the pointer — panics are safe, UB is not.
- The two output slices must never overlap: ptr and ptr.add(mid) with lengths mid and len - mid.
- from_raw_parts_mut is unsafe because the caller must guarantee validity — that's you, in the comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


