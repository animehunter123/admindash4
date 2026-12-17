
# 076 — ? Works on Option Too

## Concept

? in an Option-returning function returns None early when a step yields None.

## Task

Write a function that takes a &str and returns Option<char> for its first character, using ? on chars().next() — handling the empty string without any match or unwrap.

## Starter

```rust
fn first_char(text: &str) -> Option<char> {
    // TODO: let c = text.chars().next()?;
}
fn main() {
    println!("{:?}", first_char("rust"));
}
```

## Hints

- chars().next() already returns Option<char>.
- The function must return Option for ? to be legal here.
- Finish by wrapping the char in Some.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


