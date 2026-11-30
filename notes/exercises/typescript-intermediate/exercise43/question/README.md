# Exercise 43 — localStorage: remember things

**Track B · 43**

## Goal

The browser has a little key/value store. Use it to make the
list survive a reload — the same store admindash4's search
history lives in.

## Your task

- Save the list to localStorage on every add; load it on page load.
- Reload the page — the items must still be there.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Add two items, reload — both are still listed. (Open DevTools → Application → Local Storage to see the stored JSON.)

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
