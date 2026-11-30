# Exercise 98 — htmx out-of-band swaps (solution)

**Track A · 98**

## How it works

`hx-swap-oob="true"` on an element in the response tells htmx: do not put this in the target — find the element with the same `id` already on the page and swap it there. The main fragment still goes to `hx-target` as usual. One request, two updates, and the server stays in charge of both numbers: the list and the count can never disagree, because they came from the same response.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
