# Exercise 95 — Maud error pages: 404 and 500 in the shell

**Track A · 95**

## Goal

Error pages should wear the same shell as real pages — a visitor who hits a dead link should still recognise the site.

## Your task

- Write `fn error_page(code: u16, message: &str) -> Markup` rendering the layout with a big code and a message.
- Use it in the fallback (404) and in a `/boom` route that returns 500.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -i http://127.0.0.1:3046/nope` shows a 404 page with the site heading; `/boom` shows a 500 page.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
