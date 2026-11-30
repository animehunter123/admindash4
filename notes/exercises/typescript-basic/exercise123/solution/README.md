# Exercise 123 — Events II: delegation (solution)

**Track B · 123**

## How it works

Events bubble: a click on a button also fires the listeners on every ancestor, so one listener on the `<ul>` sees every row's clicks. `event.target` is the element actually clicked; `.closest("li")` walks up to the row it belongs to. Because the listener lives on the parent, rows added later are covered automatically — the bug that delegation exists to prevent is 'new items don't respond'.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
