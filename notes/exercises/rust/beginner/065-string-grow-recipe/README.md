
# 065 — A String That Grows

## Concept

String::new, push_str for slices and push for a single char.

## Task

Build a recipe title starting from an empty String: push_str the dish name, push a space, push_str the style, and push a final '!'. Print the finished title.

## Starter

```rust
fn main() {
    let mut title = String::new();
    // TODO: grow the title in four steps
}
```

## Hints

- push_str takes a &str; push takes a char in single quotes.
- The String must be mut from the start.
- An empty String has len 0 but is ready to grow.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


