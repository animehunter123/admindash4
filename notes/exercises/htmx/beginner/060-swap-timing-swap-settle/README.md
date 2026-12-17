
# 060 — Timing the Landing

## Concept

hx-swap modifiers swap: and settle: add delays before swapping and before settling classes are removed, which enables CSS transition effects between old and new content.

## Task

Build a quote rotator whose panel fades: clicking 'Next quote' GETs /quotes/next, and the swap uses a settle delay plus a CSS opacity transition so the new quote eases in instead of snapping. The htmx side is one attribute value with two timing modifiers.

## Starter

```html
<div id='quote'>Old quote, ready to fade.</div>
<button hx-get='/quotes/next' hx-target='#quote'>Next quote</button>
<style>#quote { transition: opacity .3s; }</style>
```

## Hints

- Modifiers ride inside the hx-swap value after the swap mode, each as name:value pairs.
- htmx adds swapping and settling classes during those windows — CSS hooks onto those class names.
- Keep delays short; a 100ms swap delay is a transition, a 2s one is a hostage situation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


