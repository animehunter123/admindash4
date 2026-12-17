
# 001 — The Bouncer at the Door

## Concept

A web server is a program that listens on a socket, accepts HTTP requests, and hands each one to your code for a response.

## Task

Before writing any Axum, sketch the journey of one request in code-shaped comments: write a tiny Rust program that prints, in order, the four things a server does forever (listen, accept, read a request, write a response). Then add a comment naming which of those steps Axum and Tokio will do for you and which step is your handler's job.

## Starter

```rust
fn main() {
    // TODO: print the four steps a server repeats forever
    // TODO: mark which steps Axum/Tokio handle vs your handler
}
```

## Hints

- The loop never ends on its own — a server runs until you stop it.
- Your handler only ever sees one request at a time; the listening and accepting happen around it.
- Think of it like a restaurant host: someone seats guests (not you), you just cook the dish they ordered.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


