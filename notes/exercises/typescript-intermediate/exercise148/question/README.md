# Exercise 148 — Online / offline indicator

**Track B · 148**

## Goal

The browser knows when the network dies. Listen for it, and say so — a page that silently fails looks broken; a page that says 'offline' looks honest.

## Your task

- Show `Online` / `Offline` in a banner, from `navigator.onLine` on load.
- Update it live on the `online` and `offline` window events.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — the banner says Online; toggle offline in devtools (or stop the network) and it flips to Offline.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
