
# 052 — Extensions, Gently

## Concept

hx-ext enables a named htmx extension on an element and its children; extensions are extra script files that add behaviors like JSON encoding or custom swap styles.

## Task

Build a small page that loads one htmx extension script (pick the class-tools or json-enc extension from the htmx distribution) and activates it with hx-ext on a wrapper div around a demo element that uses it. The goal is the wiring pattern, not mastery of the extension itself.

## Starter

```html
<div>
<p>Extension demo lives inside this wrapper.</p>
</div>
<!-- Extension script loads after htmx itself. -->
```

## Hints

- Order matters: htmx first, extension script second, hx-ext attribute third.
- hx-ext on a container applies to everything inside it, so you rarely annotate individual elements.
- Several extensions can be listed together, comma-separated, when a page needs more than one.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


