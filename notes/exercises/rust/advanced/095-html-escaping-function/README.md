
# 095 — Mini-Project: Escape Like Maud Does

## Concept

HTML escaping replaces &, <, >, ", ' with entities — ampersand FIRST, or you double-escape the entities you just wrote.

## Task

Write escape_html(&str) -> String suitable for splicing user text into markup, and a tiny render_title(title) that wraps the escaped title in an <h1>. Test with '<script>alert("x")</script>' and with a pre-escaped '&amp;' input to demonstrate the ordering trap and document the behavior you chose.

## Starter

```rust
fn escape_html(s: &str) -> String {
    // TODO: char-by-char or chained replaces — order matters
    todo!()
}
```

## Hints

- Iterating chars and pushing into a String avoids the replace-ordering bug entirely.
- Escaping is for text nodes and attribute values; it does not make URLs safe — different problem.
- Maud does this automatically per splice, which is why admindash reaches for PreEscaped so rarely.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


