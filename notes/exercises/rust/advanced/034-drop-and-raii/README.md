
# 034 — Drop It Like It's Scoped

## Concept

The Drop trait runs cleanup when a value leaves scope — RAII guards, temp files, and lock releases all hang off it.

## Task

Write a Timer guard that records its label on creation and prints elapsed time on drop, and a TempNote that deletes its backing file on drop. Nest them in scopes and predict the exact drop order in a comment before running.

## Starter

```rust
use std::time::Instant;
struct Timer { label: String, start: Instant }
// TODO: Timer::new + impl Drop printing elapsed time
```

## Hints

- Values drop in reverse order of creation within a scope.
- std::mem::drop(x) forces an early drop when scope end is too late.
- In Drop, use if-let / let _ for fallible cleanup — panicking during drop is trouble.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


