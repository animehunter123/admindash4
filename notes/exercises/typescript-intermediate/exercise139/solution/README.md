# Exercise 139 — Loading skeletons and empty states (solution)

**Track B · 139**

## How it works

The status element is a tiny state machine with three values: loading, empty, and error — the list renders only when there is data. Skeletons are grey placeholder rows that hold the layout steady, so the page does not jump when the real rows arrive. The empty state is a feature, not an absence: it tells the user what to do next, which a blank list never does.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
