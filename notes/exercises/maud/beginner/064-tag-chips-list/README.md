
# 064 — Tags as Chips

## Concept

A tag list renders each tag as a small styled span or link.

## Task

Given a post's tags, render a div.tags with one span.tag per tag prefixed with # — hashtags without the social media drama.

## Starter

```rust
use maud::{html, Markup};
fn tags(tags: &[String]) -> Markup {
    // TODO: div.tags { @for t in tags { span.tag } }
}
```

## Hints

- Build each chip's text from a literal # plus the spliced tag.
- An empty tag list can render nothing — decide and test it.
- Chips are inline elements; spans fit.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


