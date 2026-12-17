
# 053 — Result Is the Answer

## Concept

Handlers may return Result<T, E> where T and E both implement IntoResponse; Err selects the error response.

## Task

Build GET /divide/{a}/{b} with i64 path parameters returning Result<String, (StatusCode, String)>: Ok carries the quotient as text, dividing by zero returns Err with 400 and "cannot divide by zero — the void stares back". Result is how a handler says 'two kinds of ending' in its type.

## Starter

```rust
use axum::http::StatusCode;

async fn divide(
    axum::extract::Path((a, b)): axum::extract::Path<(i64, i64)>,
) -> Result<String, (StatusCode, String)> { todo!() }
```

## Hints

- Check b == 0 explicitly; integer division by zero panics, and panics make terrible error messages.
- The Err tuple (StatusCode::BAD_REQUEST, message) is itself an IntoResponse.
- Negative division is legal — only zero is the villain here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


