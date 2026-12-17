
# 078 — Code Previews: Escape the Code

## Concept

Displaying code in <pre><code> relies on the same escaping as any text — widget source containing </script> or <div> must render as inert text.

## Task

Build a widget workbench preview: a <pre class="code"><code> block showing a widget's HTML/JS source escaped, a line-number gutter built as a separate column of numbers (count from the source's lines), and a Run button. Test that source containing '</script><script>' produces no literal closing script tag in the output.

## Starter

```rust
use maud::{html, Markup};
fn code_preview(source: &str) -> Markup {
    // TODO: @let lines = source.lines().count(); gutter + pre/code with (source)
    todo!()
}
```

## Hints

- (source) inside code splices escaped — that's the whole safety story; say it in a comment.
- The gutter is a @for n in 1..=lines loop of spans.
- Never PreEscaped user code for 'syntax highlighting' without a real sanitizer — note the temptation and refuse it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


