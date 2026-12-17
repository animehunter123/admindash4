
# Maud 013 - Text, Markup & Render Trait

> Track: Maud · Exercise 13 of 25 · Hints only - no solutions.

## Concept

Strings splice escaped; Markup splices raw (already-safe). Custom types join in by implementing maud's Render trait. Confusing the two is how double-escaping or XSS bugs are born.

## Task

Implement Render for struct Stars(u8) that renders that many star characters as text, then use a Stars value inside html! alongside a normal string. In comments, state the rule: which splice escapes, which does not, and why Markup must not.

## Starter snippet

```rust
use maud::{html, Markup, Render};
struct Stars(u8);
// TODO: impl Render for Stars
```

## Hints

- Render's render_to takes &mut String - push_str your output.
- Stars output is plain characters; decide whether it needs escaping and justify.

## Check yourself

Stars(3) renders three stars inside the page; rule is stated correctly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


