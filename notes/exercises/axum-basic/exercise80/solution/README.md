# Exercise 80 — Redirects: send them somewhere else (solution)

**Track A · 80**

## How it works

`Redirect::to("/new-home")` is a 303 See Other: the browser follows it with a GET, whatever the original method was. That is why it is the right answer after a POST — the browser lands on a GET page, so refreshing cannot re-submit the form. 301 is permanent (browsers cache it, so a mistake lingers); 302/303 are temporary. Axum's `Redirect` is just a `(StatusCode, Location header)` response in disguise.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
