# Exercise 106 — htmx tabs: one panel at a time

**Track A · 106**

## Goal

Tabs are fragments with a memory: clicking a tab loads its panel, and the server marks which tab is active.

## Your task

- Three tabs (Board / Widgets / Settings) each `hx-get` their panel into `#panel`.
- The active tab gets `class="active"` — re-render the tab row in the fragment response (hint: return the tabs + panel together, or use `hx-swap-oob` for the tab row).

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3057/tab/widgets` returns the widgets panel; the page has three tabs.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
