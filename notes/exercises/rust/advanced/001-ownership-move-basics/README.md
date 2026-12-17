
# Rust 001 - Ownership & Move Basics

> Track: Rust · Exercise 1 of 25 · Hints only - no solutions.

## Concept

Every value in Rust has one owner. Assigning a non-Copy value moves it, and the old binding can no longer be used. When the owner goes out of scope, the value is dropped. admindash4 relies on this everywhere - a Node moved into a tree cannot also be kept by the caller.

## Task

Create a String title for a bookmark, move it into a function print_title that takes ownership, print it there, then note in a comment why using it afterwards fails. Then change the flow so main keeps working by passing a clone in one call - and note the cost in a comment.

## Starter snippet

```rust
fn print_title(title: String) {
    println!("{title}");
}
fn main() {
    let title = String::from("Bookmarks");
    // TODO: call print_title so main can still use title afterwards (one way only)
    // TODO: call print_title a final time
    println!("done");
}
```

## Hints

- Cloning creates a second owned value; moving does not.
- Order matters: use the original before its final move.

## Check yourself

You can explain move vs clone in one sentence each, and the program compiles.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


