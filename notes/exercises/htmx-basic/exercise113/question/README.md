# Exercise 113 — Mini dashboard 5: polling widgets

**Track A · 113**

## Goal

The mini dashboard, live: each widget polls its own fragment. The shell is static; the widgets are the only moving parts.

## Your task

- Three widgets (clock, counter, notes count); each polls its fragment every 3 seconds (`hx-trigger="every 3s"`).
- Each widget route returns just its value; the shell renders the boxes once.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3064/widget/clock` returns the time; `/` contains three polling widgets.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
