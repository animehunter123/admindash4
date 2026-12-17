
# 097 — Project: Command Desk

## Concept

Project combining an enum with data, a Vec of commands, and match dispatch to functions.

## Task

Model desk commands as an enum — Add(String), Remove(String), List, Quit — queue four in a Vec, and dispatch each with match, printing what a real bookmark CLI would do for each.

## Starter

```rust
enum Command { // TODO: Add(String), Remove(String), List, Quit
}
fn run(cmd: Command) {
    // TODO: match and print the action
}
fn main() {}
```

## Hints

- Bind the String inside Add and Remove in their match arms.
- Dispatch consumes each Command — fine, the queue is one-shot.
- A for loop over the Vec calling run keeps main tiny.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


