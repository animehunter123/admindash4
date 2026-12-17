
# 047 — RefCell: Borrow Rules at Runtime

## Concept

RefCell<T> moves borrow checking to runtime via borrow()/borrow_mut() guards, enabling mutation through a shared reference — and panics on rule-breaking instead of not compiling.

## Task

Build a view-counter for board posts that increments through &self (because the posts sit behind shared references in a cache), using RefCell<usize>. Then deliberately trigger the double-borrow panic in a test marked #[should_panic] and write what rule you broke.

## Starter

```rust
use std::cell::RefCell;
struct Post { title: String, views: RefCell<usize> }
impl Post { fn view(&self) { todo!() } }
```

## Hints

- *self.views.borrow_mut() += 1 — the guard derefs to the inner value.
- Keep guards short-lived: a borrow held across a call that also borrows will panic.
- RefCell is single-threaded; its multi-thread sibling arrives with Mutex later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


