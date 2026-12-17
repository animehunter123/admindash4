
# 079 — The Program Listens

## Concept

std::io::stdin().read_line appends a line of user input into a mutable String.

## Task

Prompt for a favorite tool, read one line into a String, trim it, and echo a greeting using the trimmed name — then run it twice with different answers.

## Starter

```rust
use std::io;
fn main() {
    println!("What is your favourite tool?");
    let mut answer = String::new();
    // TODO: read_line, trim, greet
}
```

## Hints

- read_line returns a Result — expect() with a message is idiomatic here.
- Input arrives with a trailing newline; trim() removes it.
- read_line appends, so start from an empty String.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


