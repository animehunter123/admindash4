
# 035 — Structs That Borrow

## Concept

A struct holding references needs lifetime parameters: struct Excerpt<'a> { text: &'a str } promises the excerpt never outlives its source.

## Task

Build a search-result highlighter: a Hit<'a> struct borrowing the matched line and the query from caller-owned Strings, with a method returning the line with the match wrapped in *asterisks*. Construct one from data that lives in main and explain the lifetime in a comment.

## Starter

```rust
struct Hit<'a> { line: &'a str, query: &'a str }
impl<'a> Hit<'a> {
    // TODO: fn highlighted(&self) -> String
}
```

## Hints

- The struct's lifetime parameter appears on both the struct and its impl block.
- str::find gives a byte index you can slice with — watch out for char boundaries.
- If the compiler suggests 'static, ask which owned value actually dies too early instead.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


