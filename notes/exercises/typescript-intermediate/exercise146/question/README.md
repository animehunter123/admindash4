# Exercise 146 — Drag-and-drop reorder

**Track B · 146**

## Goal

Drag-and-drop is four events: start (remember what), over (allow it), drop (move it), and a re-render from the reordered data.

## Your task

- Make each list item `draggable`; dragging one onto another reorders the list.
- Reorder the data array on drop and re-render — never move DOM nodes by hand.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — drag an item onto another and the list reorders; the order is the data array's order.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
