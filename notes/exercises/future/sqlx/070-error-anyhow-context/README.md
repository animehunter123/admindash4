
# 070 — anyhow, With Context Breadcrumbs

## Concept

anyhow::Context attaches human-readable context to errors as they bubble through application layers.

## Task

In a startup routine (load config, build pool, run migrations, seed), return anyhow::Result and wrap each step with a context message saying which stage failed. Sabotage the database URL and read the resulting error chain like a trail of breadcrumbs.

## Starter

```rust
async fn start() -> anyhow::Result<()> {
    // TODO: each step .context("...")? or with_context
    Ok(())
}
```

## Hints

- Use {:?} when printing the error to see the whole chain, not just the top line.
- Context strings describe the step ('running migrations'), not the cause — the cause is underneath.
- anyhow at the app boundary, thiserror inside the library: the two exercises are a matched pair.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


