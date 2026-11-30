# Exercise 146 — Drag-and-drop reorder (solution)

**Track B · 146**

## How it works

`dragstart` stores the dragged item's index in `dataTransfer`; `dragover` must call `preventDefault()` or the browser refuses the drop; `drop` reads the index back, splices the item out of the array and back in at the target position, then re-renders. The DOM is never the source of truth — the array is, and the render draws it. That is the same rule as the server-side drag in exercise 27, minus the server.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
