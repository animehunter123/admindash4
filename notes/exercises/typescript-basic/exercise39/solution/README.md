# Exercise 39 — Search filter on a page (solution)

**Track B · 39**

## How it works

The `input` event fires on every keystroke. The handler
re-renders: clear the list, filter the data, build the rows.
`render("")` on load shows everything. The real home search
does this same thing over a bigger index fetched from
`/api/search-index` — same loop, same filter, same re-render.
One warning kept in the code: `innerHTML = ""` is only safe
because the string is empty; user text goes through
`textContent`, never `innerHTML`.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
