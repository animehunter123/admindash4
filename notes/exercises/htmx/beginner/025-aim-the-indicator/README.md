
# 025 — Point the Spinner Somewhere Else

## Concept

hx-indicator points at the element that should receive the htmx-request class, letting a spinner live somewhere other than inside the requesting element.

## Task

Build a dashboard with one shared spinner in the header and two panel-refresh buttons that both GET their panels (/panels/a and /panels/b). Whichever button is clicked, the header spinner — and only it — shows the activity.

## Starter

```html
<header>Dashboard <span id='spin' class='htmx-indicator'>⟳ working…</span></header>
<button hx-get='/panels/a' hx-target='#panel-a'>Refresh A</button>
<div id='panel-a'></div>
```

## Hints

- hx-indicator takes a selector for the indicator element, which keeps the htmx-indicator class as usual.
- One shared indicator for many requesters is the classic use case — think global activity lights.
- The requesting element still gets its own classes; hx-indicator adds a second place that lights up.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


