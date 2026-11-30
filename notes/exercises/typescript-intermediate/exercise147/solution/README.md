# Exercise 147 — Form validation with fetch: the server says no (solution)

**Track B · 147**

## How it works

The submit handler checks `res.ok` before celebrating: on a 400 it parses the error body — same shape every time, per exercise 75 — and writes `data.error` into the field's error span. The form is never cleared on failure, because retyping is the punishment for a mistake the server caught. Client validation (exercise 124) would have caught this first; the server check is the one that matters.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
