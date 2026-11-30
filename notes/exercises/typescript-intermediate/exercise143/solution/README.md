# Exercise 143 — Tabs II: the URL remembers the tab (solution)

**Track B · 143**

## How it works

`location.hash` is the `#...` part of the URL — changing it does not reload the page, and the browser fires `hashchange` when it changes. One `show()` function reads the hash and renders the matching tab, called on load and on every `hashchange`: the URL is the single source of truth, and the buttons are just a way to change it. That is why the tab survives a refresh and can be pasted into a chat.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
