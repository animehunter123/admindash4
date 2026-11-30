# Exercise 110 — htmx lazy load: fetch when seen (solution)

**Track A · 110**

## How it works

`hx-trigger="revealed"` waits until the element is visible before issuing the request — below-the-fold widgets cost nothing until scrolled to. `load` fires immediately on page load instead, which is right for the first screen and wrong for the tenth widget. The placeholder text is the loading state: it is replaced by the real content, so the user never sees a blank box.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
