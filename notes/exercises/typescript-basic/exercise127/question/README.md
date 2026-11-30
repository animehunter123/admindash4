# Exercise 127 — Sorting a list on the page

**Track B · 127**

## Goal

Sorting in the browser is a re-render: sort the array, then draw it again. The data is the truth; the DOM is a picture of it.

## Your task

- Render the names list; buttons sort it A–Z and Z–A.
- Sort a copy (`[...names].sort(...)`), never the original order — a Reset button restores the starting order.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — A–Z shows Ada first, Z–A shows Lock first, Reset restores the original order.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
