
# 048 — Rc<RefCell<T>>: The Dynamic Duo

## Concept

Rc<RefCell<T>> combines shared ownership with shared mutability — the classic single-threaded graph and tree-with-observers pattern.

## Task

Model a chat room where several members hold Rc<RefCell<Vec<String>>> pointing at one shared message log; each member can post and read through their handle. Show that a message posted through one handle is visible through another.

## Starter

```rust
use std::{cell::RefCell, rc::Rc};
type Log = Rc<RefCell<Vec<String>>>;
struct Member { name: String, log: Log }
// TODO: post(&self, msg) and read_all(&self) -> Vec<String>
```

## Hints

- Cloning the Member's log handle clones the Rc, not the Vec inside.
- borrow() to read, borrow_mut() to push — never hold one while taking the other.
- read_all will need to clone the Vec out, or return the guard — decide and justify.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


