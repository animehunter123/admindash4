
# Rust 016 - Option Combinators: map / and_then / unwrap_or

> Track: Rust · Exercise 16 of 25 · Hints only - no solutions.

## Concept

Combinators transform Options without explicit matching: map (plain function), and_then (function returning Option), unwrap_or / unwrap_or_else (fallback), filter, and ? inside Option-returning functions.

## Task

Given Option<String> query values, chain: trim the string, drop it if empty (filter), parse it to usize (and_then with parse + .ok()), and default to 20. Write it once with combinators and once with match, and compare line count in a comment.

## Starter snippet

```rust
fn page_size(q: Option<String>) -> usize {
    // TODO: combinator version
    todo!()
}
```

## Hints

- parse returns Result - .ok() turns it into Option for and_then.
- filter's predicate receives a reference to the inner value.

## Check yourself

" 50 " -> 50, "" -> 20, None -> 20, "abc" -> 20.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


