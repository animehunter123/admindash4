
# 068 — macro_rules!: Say It Once

## Concept

Declarative macros match syntax patterns ($name:ident, $expr:expr) and expand to code, removing boilerplate that functions can't (varied argument counts and shapes).

## Task

Write a vec_of_strings! macro that turns vec_of_strings!["a", "b"] into a Vec<String> without the caller writing .to_string() forty times, and a assert_contains! test helper macro that fails with a message showing both the haystack and the needle.

## Starter

```rust
macro_rules! vec_of_strings {
    // TODO: match a comma-separated list of expressions
    () => {};
}
fn main() { let v = vec_of_strings!["docs", "rust"]; }
```

## Hints

- The repetition syntax is $( $x:expr ),* for comma-separated repeats.
- In the expansion, wrap results in a block so the macro is one expression.
- Macros expand before type checking — test errors point at expansion, so keep expansions small.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


