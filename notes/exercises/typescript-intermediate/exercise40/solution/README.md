# Exercise 40 — fetch: load JSON from an API (solution)

**Track B · 40**

## How it works

`fetch(url)` returns a promise of a response; `await`
waits for it. `res.ok` is false for 404/500 — check it, or a
server error looks like an empty page. `res.json()` parses the
body; the `as Note[]` cast tells TypeScript the shape (it cannot
verify it — the server's contract is a promise, not a proof).
`try/catch` handles a dead server. This is the exact shape of
every API call in admindash4's frontend — and the reason the
page needs `http://`, not `file://`: `fetch` to a relative URL
needs a server, which is why `server.py` serves the page AND
the API on one port.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
