
# 042 — The Route That Matched

## Concept

MatchedPath gives the route pattern (e.g. /nodes/{id}) while OriginalUri preserves the full original request URI inside nested routers.

## Task

Add a handler under a nest that returns both its MatchedPath pattern and the OriginalUri, proving the pattern hides concrete ids while the URI keeps them.

## Starter

```rust
use axum::extract::{MatchedPath, OriginalUri};
async fn probe(matched: MatchedPath, uri: OriginalUri) -> String { todo!() }
```

## Hints

- These are both extractors — just add them as handler parameters.
- Inside a nest, plain Uri is rewritten to the remainder; OriginalUri is not.
- This pair is what real request-logging middleware reaches for.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


