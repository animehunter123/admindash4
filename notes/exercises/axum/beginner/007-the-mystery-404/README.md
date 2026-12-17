
# 007 — The Mystery of the Missing Page

## Concept

A request whose path matches no route gets Axum's built-in empty 404 response automatically.

## Task

Run your two-route server and deliberately visit a path that does not exist, like /definitely-not-here. Use curl -i to capture the status line and headers of the response, and write down in a comment exactly what Axum sent back (status, body size) even though you wrote no code for that path.

## Starter

```rust
// No new handler needed. In a comment, record:
// status: ???
// body: ???
// Which line of YOUR code produced this response? (Trick question.)
```

## Hints

- curl -i shows headers plus body; curl -s -o /dev/null -w "%{http_code}" shows just the code.
- The body is empty — nobody wrote a friendly message yet. That changes later in this course.
- This default exists so a server never just hangs up on a lost visitor.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


