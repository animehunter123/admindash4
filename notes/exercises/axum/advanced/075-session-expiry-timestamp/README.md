
# 075 — Sessions Grow Old

## Concept

Storing an expiry Instant beside each session lets lookups reject stale tokens and lazily clean them up.

## Task

Extend the handmade session store so each entry carries an expiry 60 seconds out, /me rejects expired tokens with 401 and removes them, and a test with a backdated entry proves expiry works without waiting a minute.

## Starter

```rust
struct Session { user: String, expires: Instant }
type Sessions = Arc<Mutex<HashMap<String, Session>>>;
// TODO: check expires on lookup, remove when stale
```

## Hints

- Let tests insert an already-expired Session directly into the map.
- Instant::now() comparisons avoid all clock/timezone pain.
- Removal on failed lookup is lazy cleanup — note the trade-off in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


