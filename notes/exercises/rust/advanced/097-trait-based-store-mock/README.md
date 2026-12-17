
# 097 — Mini-Project: Trait Stores and Test Doubles

## Concept

Programming against a trait (trait Store { load, save }) lets tests swap the real JSON-file store for an in-memory fake — dependency inversion in miniature.

## Task

Define a Store trait for bookmark data, implement JsonStore (real file via your atomic save) and MemoryStore (RefCell<Vec> inside), and write the business function add_bookmark<S: Store>(store: &S, ...) once. Test add_bookmark against MemoryStore only, and note how the handler-shaped code never knows which store it got.

## Starter

```rust
trait Store {
    fn load(&self) -> Result<Vec<Node>, String>;
    fn save(&self, nodes: &[Node]) -> Result<(), String>;
}
// TODO: MemoryStore with RefCell, add_bookmark<S: Store>
```

## Hints

- Methods take &self, so interior mutability (RefCell/Mutex) does the storing for the fake.
- Generic <S: Store> monomorphizes; Box<dyn Store> also works — try the generic first.
- This is the seam admindash's store.rs provides for swapping JSON for sqlite later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


