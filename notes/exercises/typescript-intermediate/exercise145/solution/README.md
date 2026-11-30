# Exercise 145 — Toast notifications (solution)

**Track B · 145**

## How it works

A toast is a div appended to a fixed container, plus a `setTimeout` that calls `.remove()` on it after 3 seconds. The timer is per-toast, so several can stack and expire independently. The `kind` parameter picks a class — green for ok, red for error — because a toast that looks the same for success and failure teaches the user to ignore it. This is the client-side twin of the htmx toast in exercise 107.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
