
# 098 — Project: Backwards Noticeboard

## Concept

Project combining split_whitespace, Vec collection, reversed iteration and String joining.

## Task

Take the notice 'the meeting moved to friday' and print it word-reversed ('friday to moved meeting the'), then print each word backwards by chars for a second, sillier notice.

## Starter

```rust
fn main() {
    let notice = "the meeting moved to friday";
    // TODO: collect words, reverse order, join and print
    // TODO: print each word's chars in reverse
}
```

## Hints

- collect::<Vec<_>>() gathers the split words.
- .iter().rev() walks the Vec backwards without sorting anything.
- chars().rev() plus collect::<String>() flips a single word.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


