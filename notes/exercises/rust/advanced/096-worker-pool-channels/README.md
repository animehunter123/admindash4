
# 096 — Mini-Project: A Tiny Worker Pool

## Concept

A worker pool shares one channel receiver among threads via Arc<Mutex<Receiver>>, dispatching jobs and collecting results on a second channel.

## Task

Build a pool of 3 workers that processes render jobs (id, title) into HTML-ish strings and returns all results to main, order unspecified. Shut it down cleanly by dropping the job sender and joining every handle — no detached threads, no sleeps.

## Starter

```rust
use std::sync::{mpsc, Arc, Mutex};
// TODO: spawn 3 workers sharing Arc<Mutex<rx>>, each sending results on a results channel
// TODO: send 10 jobs, drop sender, collect 10 results, join
```

## Hints

- The Mutex around Receiver exists only to share it; each worker locks, recv()s one job, unlocks, then works.
- Locking across the whole job would serialize the pool — lock only for the recv.
- Results channel closes when all worker clones of its sender drop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


