
# 069 — Many Readers, One Writer

## Concept

tokio's RwLock allows many concurrent readers or one writer, suiting read-heavy stores better than a plain Mutex.

## Task

Move a bookmark store behind Arc<RwLock<Vec<Node>>>, write a search handler taking a read lock and a create handler taking a write lock, and add a comment naming a workload where Mutex would still win.

## Starter

```rust
type Store = Arc<RwLock<Vec<Node>>>;
async fn search(State(s): State<Store>) { /* TODO: read() */ }
async fn create(State(s): State<Store>) { /* TODO: write() */ }
```

## Hints

- read().await and write().await are the two guard acquisitions.
- Never hold the write guard across another .await that could deadlock readers.
- std vs tokio RwLock: in async handlers the tokio one avoids blocking threads.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


