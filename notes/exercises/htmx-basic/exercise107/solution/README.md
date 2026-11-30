# Exercise 107 — htmx toasts: tell them it worked (solution)

**Track A · 107**

## How it works

A toast is a one-line out-of-band swap: the response carries a `#toast` element and htmx replaces the empty toast slot on the page. It needs no timer in this exercise — the next add overwrites it, and the page starts with an empty toast div. The pattern generalises: any action can announce itself by including a toast in its response, and the toast's text is the server's confirmation, not a guess by the client.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
