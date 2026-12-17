
# 091 — Public Door, Staff Door

## Concept

One process can run two servers on two ports by spawning a second axum::serve in a tokio task.

## Task

Run a public app on port 3000 (GET / -> "public") and an admin app on port 3001 (GET / -> "staff only, obviously not secure") concurrently: build both, tokio::spawn the second serve, and await the first in main. Curl both ports. This is a topology trick, not security — the comment in your code must admit the admin port is protected by nothing but obscurity.

## Starter

```rust
#[tokio::main]
async fn main() {
    // TODO: build two apps + two listeners
    // TODO: tokio::spawn one serve, await the other
}
```

## Hints

- Each server needs its own TcpListener bound to its own port.
- tokio::spawn returns a handle you can drop for fire-and-forget background serving.
- Both serves are futures; main awaiting only one is fine because spawn keeps the other alive.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


