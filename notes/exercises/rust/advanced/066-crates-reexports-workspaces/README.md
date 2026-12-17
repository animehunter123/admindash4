
# 066 — pub use and Tidy Crates

## Concept

pub use re-exports items at a shorter path, lib.rs curates the public API, and a Cargo workspace lets several crates share one lockfile and target dir.

## Task

Refactor a pretend store module: bury models::nodes::Node behind a clean pub use crate::models::Node re-export, mark genuinely internal helpers pub(crate), and sketch (in comments plus a real folder layout you create) how admindash4's store could split into a data crate and a web crate in one workspace.

## Starter

```rust
// lib.rs sketch in a single file:
mod models { pub struct Node { pub title: String } }
// TODO: pub use models::Node; and a pub(crate) helper inside models
```

## Hints

- Users of your crate should import from the curated path, not the internal folder maze.
- pub(crate) is the sweet spot for 'shared inside, hidden outside'.
- A workspace root Cargo.toml has [workspace] and members — no [package].

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


