
# 077 — FromStr: Parse Like You Mean It

## Concept

Implementing FromStr lets "red".parse::<Colour>() work, with your own error type as the Err — the standard front door for text-to-value conversion.

## Task

Implement FromStr for a Priority enum (low/medium/high, case-insensitive, also accepting 1/2/3) with a ParsePriorityError that Display's the offending input, and for a simple rgb(1,2,3) Colour parser. Use both through .parse() in tests, including failure cases.

## Starter

```rust
use std::str::FromStr;
#[derive(Debug, PartialEq)] enum Priority { Low, Medium, High }
// TODO: impl FromStr with type Err = ParsePriorityError
```

## Hints

- Normalize first: trim + to_lowercase before matching arms.
- The Err type should carry the original input so the message can quote it.
- str::parse uses FromStr — implementing the trait is all it takes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


