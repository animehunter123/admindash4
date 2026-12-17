
# 066 — format! the Invitation

## Concept

format! builds a new String from placeholders without printing; + concatenates but moves the left operand.

## Task

Use format! to assemble an invitation from a host name, a party name and a date held in separate variables, store it, and print it — keeping all three originals usable afterwards.

## Starter

```rust
fn main() {
    let host = String::from("Ada");
    let party = "Borrow-Checker Ball";
    let date = "Friday";
    // TODO: let invite = format!(...);
}
```

## Hints

- format! uses the same placeholder rules as println!.
- Unlike +, format! only borrows its arguments.
- Print host after building the invite to prove it survived.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


