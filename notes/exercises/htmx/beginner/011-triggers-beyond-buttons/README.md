
# 011 — Divs Can Fetch Too

## Concept

The default hx-trigger depends on the element: click for most elements, change for inputs and selects, and submit for forms.

## Task

Build a color swatch div — not a button — that GETs /palette/random on click and swaps its own background description text with the result. Then write down why no hx-trigger attribute was needed for the click to work.

## Starter

```html
<div hx-get='/palette/random' hx-swap='outerHTML' style='border:1px solid #888;padding:1rem'>
Click me, I am a div and I fetch things now.
</div>
```

## Hints

- htmx attaches a sensible default trigger per element type; buttons and divs both default to click.
- Adding hx-trigger='click' explicitly changes nothing here, which is exactly the lesson.
- Non-button click targets are common for cards and rows in server-rendered apps.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


