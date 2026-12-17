
# 077 — expect Leaves a Note

## Concept

expect panics with your message plus the error, making failures self-explaining; unwrap panics bare.

## Task

Parse a port number string with expect and a message that says which config value failed, then in a comment explain when expect beats unwrap and when neither belongs (hint: user input).

## Starter

```rust
fn main() {
    let port_text = "8080";
    // TODO: parse with expect and a helpful message
}
```

## Hints

- expect is called on the Result, before any unwrapping happens.
- Write the message as the situation, not the word error.
- A value the program itself guarantees is expect's natural home.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


