
# 010 — Taking the Server's Pulse

## Concept

A /health endpoint is a conventional route that load balancers and monitors poll to check the server is alive.

## Task

Add GET /health returning the text "ok" to any earlier server, then write a small shell loop (or repeated curls) that polls it five times and prints each status code. This humble two-letter reply is what keeps production systems honest at 3 a.m.

## Starter

```rust
async fn health() -> &'static str {
    // TODO: the two hardest-working letters in ops
}

// TODO: register /health next to your existing routes
```

## Hints

- Health handlers do no real work — if the handler runs at all, the server is up.
- curl -s -w "\n%{http_code}\n" shows body and code together for easy eyeballing.
- Keep it on its own route so monitors never have to parse your home page.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


