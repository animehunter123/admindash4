
# 074 — Aliases, and the ! Type

## Concept

type aliases rename complex types for readability (type Thunk = Box<dyn Fn()>), and the never type ! marks functions that never return (panic, exit, infinite loop).

## Task

Tidy a callback registry: alias the gnarly HashMap<String, Box<dyn Fn(&str) -> Result<String, String>>> into a Handlers type, then write a bail(message) -> ! helper that logs and panics, and use it in a match arm so the match's type unifies without a dummy value.

## Starter

```rust
use std::collections::HashMap;
type Handlers = HashMap<String, Box<dyn Fn(&str) -> Result<String, String>>>;
fn bail(msg: &str) -> ! { todo!() }
```

## Hints

- Aliases create no new type — UserId-style safety needs a struct, aliases are just shorthand.
- ! coerces to any type, which is why match arms ending in bail type-check.
- continue and break also have type ! — same trick inside loops.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


