
# 057 — A File, Served Straight

## Concept

include_str! embeds a file's contents into the binary at compile time; a handler can return them as a response body.

## Task

Create a file motto.txt next to your source with a stirring motto, embed it with include_str!, and serve it at GET /motto.txt. Then edit the text file, rebuild, and observe: the served content only changes after recompiling — your binary is a time capsule, not a window.

## Starter

```rust
const MOTTO: &str = include_str!("motto.txt");

async fn motto() -> &'static str {
    // TODO: hand back the constant
    todo!()
}
```

## Hints

- The path in include_str! is relative to the source file that contains the macro.
- include_str! runs at compile time; a missing file is a compile error, not a 404.
- Place motto.txt in the same folder as the .rs file for the simplest path.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


