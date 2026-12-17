
# 050 — Threads: Spawn, Move, Join

## Concept

thread::spawn takes a move closure, returns a JoinHandle, and join() both waits and retrieves the thread's return value (or its panic).

## Task

Split a long list of URLs across four worker threads that each count how many start with https, move their chunk into each thread, join all handles, and total the counts. Then make one worker return its chunk's longest URL instead of a count.

## Starter

```rust
use std::thread;
fn count_https(chunks: Vec<Vec<String>>) -> usize {
    let handles: Vec<_> = chunks.into_iter().map(|chunk| thread::spawn(move || todo!())).collect();
    todo!()
}
```

## Hints

- move is required because the thread may outlive the caller's stack frame.
- handle.join().unwrap() yields the closure's return value.
- Collect handles first, join later — joining inside the spawn loop serializes everything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


