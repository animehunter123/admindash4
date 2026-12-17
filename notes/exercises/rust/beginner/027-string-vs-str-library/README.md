
# 027 — Two Kinds of Text

## Concept

String is owned and growable; &str is a borrowed string slice, often a literal.

## Task

Store a library name as a string literal, turn it into an owned String, append the words ' — Est. 1897' to the owned one, and print both to show only one could grow.

## Starter

```rust
fn main() {
    let literal = "City Library";
    // TODO: make an owned String from it and grow it
}
```

## Hints

- String::from(literal) creates an owned copy.
- push_str appends a &str to a String.
- The literal's type is &str and it cannot be pushed onto.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


