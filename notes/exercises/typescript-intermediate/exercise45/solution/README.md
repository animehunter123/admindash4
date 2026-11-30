# Exercise 45 — Tabs: show one section at a time (solution)

**Track B · 45**

## How it works

`classList.toggle("hidden", !active)` sets the class from a
boolean — no if/else needed. One `show(name)` function owns the
state: every button calls it, so the tabs can never disagree
with each other. The tab names live in one array, so adding a
fourth tab is one line plus HTML. admindash4's widget sandbox
modal and the RemoteShell wizard use this exact pattern.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
