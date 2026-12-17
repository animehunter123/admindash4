
# 069 — Macros: Repetition and Recursion

## Concept

macro_rules! handles repetition with $(...)* / $(...),+ and can call itself recursively to process inputs one piece at a time, like a tiny syntax compiler.

## Task

Write a hashmap_literal! macro accepting hashmap_literal!{ "a" => 1, "b" => 2 } that builds a HashMap, supporting a trailing comma and the empty case. Then write a count_tts! macro that counts its token trees at compile time for a fixed-size array initializer.

## Starter

```rust
macro_rules! hashmap_literal {
    // TODO: key => value pairs, optional trailing comma, empty case
    () => {};
}
```

## Hints

- Multiple matcher arms are tried in order — put the empty case first or last carefully.
- Build the map in a block: create, insert per repetition, yield the map.
- Recursion depth is limited (default 128) — fine for literals, not for novels.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


