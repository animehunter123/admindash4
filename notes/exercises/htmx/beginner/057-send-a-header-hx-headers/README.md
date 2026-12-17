
# 057 — A Note in the Envelope

## Concept

hx-headers adds custom HTTP headers, written as JSON, to an element's requests — commonly for things like a client identifier or a partial-rendering hint the server understands.

## Task

Build a fragment loader that GETs /widgets/clock while sending an 'X-Requested-With: htmx-demo' style custom header of your own invention (name it X-Demo-Client with value 'htmx-basic'). Confirm it in the Network tab's request headers.

## Starter

```html
<h2>Widget Demo</h2>
<div hx-get='/widgets/clock' hx-trigger='load'>Clock loading…</div>
```

## Hints

- The value is JSON inside the attribute — same quoting dance as hx-vals, single quotes outside, double inside.
- Servers often use an HX-Request header that htmx already sends automatically; custom headers are for your own conventions.
- Headers are invisible in the page; the Network tab is the only honest witness.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


