
# Rust 014 - Error Handling with Result

> Track: Rust · Exercise 14 of 25 · Hints only - no solutions.

## Concept

Result<T, E> is Ok(T) or Err(E). Prefer returning it over panicking for anything a caller could recover from - bad user input, missing files, invalid JSON.

## Task

Write fn parse_page_size(s: &str) -> Result<usize, String> that parses a positive number (reject 0 and non-numbers with distinct messages). Handle the result at the call site with match, printing value or error.

## Starter snippet

```rust
fn parse_page_size(s: &str) -> Result<usize, String> {
    // TODO
    todo!()
}
```

## Hints

- s.parse::<usize>() gives a Result you can map_err into your message.
- Keep the error as data; decide where it becomes a message.

## Check yourself

"20" succeeds, "0" and "abc" fail with different messages.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


