
# 030 — Queues, Drains, and Retains

## Concept

VecDeque is a ring-buffer queue with cheap push_front/pop_front; Vec::retain, drain, and dedup reshape a Vec in place.

## Task

Implement a print-shop job queue on VecDeque (VIP jobs jump the front) and a cleanup pass that retains only bookmarks whose URL starts with https, draining the rejects into a separate Vec for a warning list.

## Starter

```rust
use std::collections::VecDeque;
struct JobQueue { jobs: VecDeque<String> }
// TODO: push, push_vip, next_job
// TODO: fn split_by_https(urls: Vec<String>) -> (Vec<String>, Vec<String>)
```

## Hints

- VecDeque::pop_front returns Option<T> — perfect for 'no jobs left'.
- retain keeps elements where the closure is true and drops the rest silently.
- drain(..) with a filter, or partition on an iterator, splits owned data without clones.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


