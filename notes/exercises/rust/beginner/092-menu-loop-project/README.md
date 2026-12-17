
# 092 — Project: Snack Bar Menu Loop

## Concept

Project combining loop, stdin reading, and match on a trimmed command string.

## Task

Run a snack-bar loop that reads commands: 'menu' prints the snacks, 'order' asks for and echoes one item name, 'quit' breaks with a goodbye. Anything else gets a confused-but-friendly reply.

## Starter

```rust
use std::io;
fn main() {
    loop {
        // TODO: prompt, read_line into a String, match its trim()
    }
}
```

## Hints

- Match on the trimmed string with string-literal arms and a _ arm.
- Each iteration needs a fresh input String.
- break inside the 'quit' arm ends the loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


