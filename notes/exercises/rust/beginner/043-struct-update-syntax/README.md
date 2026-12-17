
# 043 — Second Account, Less Typing

## Concept

Struct update syntax .. fills remaining fields from another instance.

## Task

Create a User with email, username and level, then create a second user with a different email but everything else borrowed from the first using update syntax. Print both usernames.

## Starter

```rust
struct User { email: String, username: String, level: u32 }
fn main() {
    // TODO: build user1, then user2 with ..user1
}
```

## Hints

- The ..instance goes last in the field list.
- Fields you name explicitly override the copied ones.
- Remember String fields move — order your prints carefully.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


