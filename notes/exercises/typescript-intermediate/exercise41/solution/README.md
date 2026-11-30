# Exercise 41 — fetch: post JSON to an API (solution)

**Track B · 41**

## How it works

POST with `fetch` needs three things: `method: "POST"`,
a `Content-Type: application/json` header, and a `body` made by
`JSON.stringify(...)`. The handler re-fetches the whole list
after the POST instead of guessing: the server is the source of
truth, so the page can never disagree with it. Splitting the
code into `loadNotes()` and `render()` keeps each half testable
and re-usable — the same split admindash4's page scripts use.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
