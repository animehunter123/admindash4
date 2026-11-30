# Exercise 72 — Response headers and status codes

**Track A · 72**

## Goal

A handler can return a tuple: status, headers, body. That is how a server says 'created', 'cached', or 'try again later'.

## Your task

- Return status 201 with an `x-panel: board` header and the body `"created"`.
- Add a second route `/old` returning 410 Gone.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -i http://127.0.0.1:3023/` shows `201` and `x-panel: board`; `/old` shows `410`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
