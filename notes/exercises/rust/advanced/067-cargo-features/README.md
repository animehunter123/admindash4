
# 067 — Features: Optional Superpowers

## Concept

Cargo features gate optional dependencies and code with #[cfg(feature = "...")], letting consumers pay compile-time only for what they enable.

## Task

Add a pretend 'colours' feature to a small crate: when enabled, a banner function returns an ANSI-colored string; when disabled it returns plain text — same signature either way. Verify both builds compile and test the plain path unconditionally.

## Starter

```rust
// Cargo.toml sketch: [features] colours = []
fn banner(msg: &str) -> String {
    #[cfg(feature = "colours")]
    { todo!() }
    #[cfg(not(feature = "colours"))]
    { msg.to_string() }
}
```

## Hints

- cfg blocks that return values need the function structured so exactly one branch produces the return.
- Features are additive — enabling one must never break code that compiled without it.
- Test both with cargo test and cargo test --features colours.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


