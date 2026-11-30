# Exercise 133 — Search, filter, and sort — together

**Track B · 133**

## Goal

Search, filter, and sort are three views of one list. Keep the raw data, derive the view, render the view.

## Your task

- Fetch the notes once; a search box, a sort select (title A–Z / Z–A), and a filter (all / short titles) combine to one rendered list.
- Every control re-renders from the same `apply()` function.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — searching `rust`, sorting Z–A, and filtering all work together, not just alone.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
