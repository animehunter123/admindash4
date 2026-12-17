
# 049 — Weak Links Break Cycles

## Concept

Rc cycles leak memory because the count never reaches zero; Weak<T> references don't keep values alive and must be upgrade()d, returning Option<Rc<T>>.

## Task

Build a parent/children tree node where children own parents only weakly (Rc down, Weak up). Write a test proving a detached subtree actually frees: create a cycle the strong way in a comment, then show Weak::upgrade returning None after the parent drops.

## Starter

```rust
use std::{cell::RefCell, rc::{Rc, Weak}};
struct Node { name: String, parent: RefCell<Weak<Node>>, children: RefCell<Vec<Rc<Node>>> }
// TODO: add_child(parent: &Rc<Node>, child: Rc<Node>)
```

## Hints

- Rc::downgrade(&rc) makes a Weak; weak.upgrade() gives Option<Rc<Node>>.
- A child pointing strongly at its parent plus parent at child is the classic leak.
- Use Rc::strong_count and weak_count prints to watch the cycle not form.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


