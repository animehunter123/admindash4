
# Rust 010 - Defining & Implementing Traits

> Track: Rust · Exercise 10 of 25 · Hints only - no solutions.

## Concept

A trait is a shared behavior contract. Types implement it, and code generic over the trait can use any implementor. Think Display, Clone, or summarizing different node kinds admindash-style.

## Task

Define trait Summarise { fn summary(&self) -> String; }. Implement it for your Bookmark struct and for struct Folder { name: String, count: usize }. Print both summaries.

## Starter snippet

```rust
trait Summarise { fn summary(&self) -> String; }
// TODO: two impls
```

## Hints

- Syntax: impl Summarise for Bookmark { ... }.
- A default method in the trait body can be overridden or inherited.

## Check yourself

Both types produce sensible, different summaries through the same trait method.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


