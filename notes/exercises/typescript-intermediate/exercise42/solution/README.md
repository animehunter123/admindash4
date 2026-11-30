# Exercise 42 — Loading and error states (solution)

**Track B · 42**

## How it works

Every async action has three states: loading, success,
error. The HTML starts in 'loading…' (written in the file, so it
shows even before the script runs); the `try/catch` moves it to
an error message that says what to do ('is server.py running?').
After a POST, `setStatus("saved ✓")` confirms, and
`setTimeout` clears it after 2 seconds. admindash4 does this
with toasts; the idea is identical — never leave the user
guessing whether the click worked.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
