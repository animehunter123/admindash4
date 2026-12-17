
# 100 — Capstone: Web App Core, No Framework

## Concept

Capstone: a whole admindash-shaped core — state behind Arc<Mutex>, handler functions, undo, migrations, search — composed from every pattern in this track, minus the HTTP layer.

## Task

Assemble AppCore: it boots by loading a data file (migrating old versions, seeding if missing), exposes handler-shaped methods search(q), add_node(parent, title, href) with undo support, board_page(page) with pagination, and save() with atomic writes. Write an end-to-end test that boots from a v1 file, adds and undoes a bookmark, searches for it, and checks page 1 of the board.

## Starter

```rust
struct AppCore { state: std::sync::Arc<std::sync::Mutex<Vec<Node>>>, path: std::path::PathBuf /* TODO: history stacks */ }
impl AppCore {
    fn boot(path: std::path::PathBuf) -> Result<Self, String> { todo!() }
    // TODO: search, add_node, undo, board_page, save
}
```

## Hints

- Compose, don't reinvent: nearly every method is an earlier exercise wearing a new hat.
- Lock once per method and clone out what handlers need — never hold the guard across a save's I/O if you can avoid it (document your choice).
- The end-to-end test is the real deliverable: if it reads like a user story, the design is right.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


