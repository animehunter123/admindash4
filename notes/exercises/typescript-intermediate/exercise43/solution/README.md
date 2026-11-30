# Exercise 43 — localStorage: remember things (solution)

**Track B · 43**

## How it works

`localStorage` stores strings per origin (per site):
`setItem(key, string)`, `getItem(key)` (which returns `null`
when the key is missing). Arrays and objects go through
`JSON.stringify` / `JSON.parse`. Two disciplines: guard the
parse with `try/catch` (a user can corrupt the stored value by
hand, and the page must not die), and validate the shape
(`Array.isArray` + a type filter). admindash4 stores search
history exactly this way (`eu_freq`, `eu_recent`,
`eu_last_query`) — and never renames those keys, so history
survives upgrades.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
