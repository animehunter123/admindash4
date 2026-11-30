# Exercise 121 — DOM: querySelectorAll and classList

**Track B · 121**

## Goal

`querySelectorAll` finds every match at once; `classList` is the safe way to flip a class. Together they style a whole list in three lines.

## Your task

- Give every `.item` a click handler that toggles the `done` class on the clicked item.
- Add a 'Mark all' button that adds `done` to every item.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — clicking an item strikes it through; 'Mark all' strikes them all.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
