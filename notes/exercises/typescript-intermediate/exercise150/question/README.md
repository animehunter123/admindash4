# Exercise 150 — Small client app 2: the dashboard

**Track B · 150**

## Goal

The final exercise: a dashboard page — clock, widgets from the API, notes with add — and a map back to admindash4.

## Your task

- A clock ticking every second (exercise 120), widgets loaded from `/api/widgets` (exercise 132), notes loaded from `/api/notes` with an add form (exercise 136).
- Remember the last search query in localStorage (exercise 52's trick) and restore it on load.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — the clock ticks, three widgets render (weather greyed out as disabled), notes load, and your last search survives a reload.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
