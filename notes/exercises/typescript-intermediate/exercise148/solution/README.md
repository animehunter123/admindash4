# Exercise 148 — Online / offline indicator (solution)

**Track B · 148**

## How it works

`navigator.onLine` is a boolean snapshot: true when the browser thinks it has a network, false when it knows it does not. The `online` and `offline` events on `window` fire when that changes, so one render function called from all three places keeps the banner true. It is a hint, not a guarantee — a captive portal can say online while nothing loads — which is why fetches still need their own error handling (exercise 131).

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
