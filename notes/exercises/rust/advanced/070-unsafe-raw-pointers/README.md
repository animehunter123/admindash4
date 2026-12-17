
# 070 — unsafe: Read the Warning Label

## Concept

unsafe grants five superpowers (raw pointer deref, unsafe fn calls, mutable statics, unsafe traits, union fields) and makes YOU the borrow checker's guarantor inside that block.

## Task

In a single-file playground, create raw pointers *const i32 and *mut i32 from safe references, read and modify through them inside small unsafe blocks, and write a comment over every unsafe block stating the invariant you're upholding. Keep every pointer derived from live, aligned, initialized data.

## Starter

```rust
fn main() {
    let mut n = 41;
    let r1 = &n as *const i32;
    let r2 = &mut n as *mut i32;
    // SAFETY: TODO — write the invariant, then read/increment in unsafe blocks
}
```

## Hints

- Creating a raw pointer is safe; dereferencing it is the unsafe part.
- Shrink unsafe blocks to the exact lines that need them — auditability is the point.
- If you can't write the SAFETY comment convincingly, the code isn't ready.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


