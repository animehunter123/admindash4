
# 048 — Download This Report, Human

## Concept

A Content-Disposition: attachment header turns a normal response into a browser download with a chosen filename.

## Task

Serve GET /report.csv that generates CSV text in memory and returns it with content-type text/csv and an attachment disposition naming it monthly-report.csv.

## Starter

```rust
async fn report() -> impl IntoResponse {
    let csv = "id,title\n1,Hello\n";
    // TODO: headers for csv + attachment filename
    todo!()
}
```

## Hints

- Build the header value as format!("attachment; filename=\"...\"").
- Return a (StatusCode, headers, body) tuple or a Response builder.
- Assert both headers in a oneshot test, not just the body text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


