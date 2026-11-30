# Exercise 136 — CRUD client: create with POST (solution)

**Track B · 136**

## How it works

The POST body is `JSON.stringify({ title, body })` with the JSON content-type header — without the header, the server cannot parse it. Re-fetching after the POST (instead of appending locally) means the page shows the server's truth, including the id it assigned. The status line is the feedback: 'added!' on 201, the server's error message otherwise.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
