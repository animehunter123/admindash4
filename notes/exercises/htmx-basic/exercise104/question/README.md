# Exercise 104 — htmx swaps: replace, append, prepend

**Track A · 104**

## Goal

Where the fragment lands is a choice: replace the target's insides, replace the target itself, or append to it. Pick wrong and the list eats itself.

## Your task

- Three buttons fetch `/frag`: one with `hx-swap="innerHTML"`, one `outerHTML`, one `beforeend`, each into its own target div.
- The fragment is `<p>fresh</p>` — observe (in the browser) which target survives each swap.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3055/frag` returns `<p>fresh</p>`; the page has three buttons with three different `hx-swap` values.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
