
# 031 — Nested Router, Own Diary

## Concept

A nested router can carry its own state type via with_state, independent of the outer router's state.

## Task

Give an inner /diary router its own Arc<Mutex<Vec<String>>> state while the outer app has a String title state, and show a diary handler reading only the inner state.

## Starter

```rust
type Diary = Arc<Mutex<Vec<String>>>;
fn diary_routes() -> Router { todo!() }
// TODO: with_state on the inner router, nest it
```

## Hints

- with_state is called on the sub-router before nest() sees it.
- Once a router has concrete state it nests into Router<()> parents cleanly.
- Handlers declare State<Diary> exactly as with top-level state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


