
# 074 — Parse It, Match It

## Concept

Operations like str::parse return Result<T, E> with Ok and Err variants to match on.

## Task

Parse the strings '42' and 'banana' into i32, matching on each Result to print the number or a friendly failure line naming the offending text.

## Starter

```rust
fn main() {
    let good = "42";
    let bad = "banana";
    // TODO: parse both and match on the Results
}
```

## Hints

- Annotate the target type: let n: Result<i32, _> or use the match directly on "42".parse::<i32>().
- The Err arm binds the error; printing it with {} shows the reason.
- Both arms are required — Result matching is exhaustive too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


