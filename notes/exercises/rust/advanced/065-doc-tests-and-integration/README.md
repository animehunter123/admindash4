
# 065 — Doc Tests Pull Double Duty

## Concept

Code fences in /// doc comments compile and run as tests (keeping docs honest), while tests/ folder integration tests exercise only the crate's public API.

## Task

Document a slugify() function with two doc examples (including one edge case with punctuation), then write an integration-style test module that uses slugify plus a tree-flatten helper strictly through their public signatures, as a stranger would.

## Starter

```rust
/// Turns a title into a URL slug.
///
/// ```
/// // TODO: an example the compiler will run
/// ```
pub fn slugify(title: &str) -> String { todo!() }
```

## Hints

- cargo test runs doc tests separately — watch for the 'Doc-tests' line in output.
- Hidden lines in doc examples start with # so setup doesn't clutter the docs.
- If the integration test needs a private helper, that's the API design talking to you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


