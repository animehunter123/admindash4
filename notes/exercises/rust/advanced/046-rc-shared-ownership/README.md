
# 046 — Rc: Many Owners, One Value

## Concept

Rc<T> is a reference-counted pointer for single-threaded shared ownership; the value dies when the last Rc drops.

## Task

Share one central Tag registry between three bookmark folders using Rc<Vec<String>>, clone the Rc (not the Vec) into each folder, and print Rc::strong_count at each step to watch the count rise and fall as folders drop.

## Starter

```rust
use std::rc::Rc;
struct Folder { name: String, tags: Rc<Vec<String>> }
// TODO: build registry, share it, print strong_count along the way
```

## Hints

- Rc::clone(&rc) bumps the count cheaply; rc.clone() works too but hides the cheapness.
- Rc is not Send — the compiler will stop you moving it into a thread, by design.
- Drop folders in a scope to see the count fall in your prints.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


