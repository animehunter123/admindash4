# Exercise 38 — Render a list of objects (solution)

**Track B · 38**

## How it works

A render function is a loop that turns data into nodes:
create the card, fill it, attach it. The `if (!app.enabled)`
branch is the conditional rendering from Maud exercise A19, in
TypeScript clothes. Keep the rendering in one place — when the
card design changes, one loop changes, not every card. In
admindash4 the server renders these cards in Maud and the browser
renders the live-updating ones (CopyPasta cards, search results)
in TypeScript; both follow this shape.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
