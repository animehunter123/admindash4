
# 068 — Log the Visit, Not the Secrets

## Concept

Hand-written logging middleware controls exactly what is recorded — method and path yes, query strings with tokens no.

## Task

Write middleware that prints method plus path only (never the query string), runs the request, then prints the response status; test /login?token=secret and assert via code inspection that the token can never reach the log line.

## Starter

```rust
async fn log_line(req: Request, next: Next) -> Response {
    // TODO: use req.method() and req.uri().path() — not the full Uri
    todo!()
}
```

## Hints

- uri().path() excludes the query; uri() itself would include it.
- Print after next.run too so the status code is available.
- Structure the log line in a small helper fn so it is unit-testable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


