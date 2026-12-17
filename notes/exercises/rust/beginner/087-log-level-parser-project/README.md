
# 087 — Project: Log Level Parser

## Concept

Project combining an enum, a parse function returning Result, and match on the outcome.

## Task

Define a LogLevel enum (Info, Warn, Error), write parse_level that maps text to Result<LogLevel, String>, and run it over ['info', 'WARN', 'error', 'meh'] printing a symbol per success and the error text per failure.

## Starter

```rust
#[derive(Debug)]
enum LogLevel { Info, Warn, Error }
fn parse_level(text: &str) -> Result<LogLevel, String> {
    // TODO: lowercase the text, match it, Ok or Err
}
fn main() {}
```

## Hints

- text.to_lowercase() makes the match case-insensitive.
- The Err variant can carry format! text naming the bad input.
- Match arms on a &str pattern use string literals.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


