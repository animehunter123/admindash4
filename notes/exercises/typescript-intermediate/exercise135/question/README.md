# Exercise 135 — Pagination, client-side

**Track B · 135**

## Goal

Paging in the browser is a slice: `items.slice((page-1)*perPage, page*perPage)`. The page number is the only state.

## Your task

- Show 12 items, 5 per page, with Prev/Next buttons and a `Page 1 of 3` line.
- Disable Prev on page 1 and Next on the last page.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — page 1 shows items 1–5, Next shows 6–10, Next again shows 11–12 with Next disabled.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
