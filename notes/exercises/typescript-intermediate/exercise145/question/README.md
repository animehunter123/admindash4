# Exercise 145 — Toast notifications

**Track B · 145**

## Goal

A toast is a message with an expiry date: show it, and a timer removes it. The user never has to dismiss good news.

## Your task

- A `toast(message, kind)` function creates a div in `#toasts`, styles it by kind (`ok` / `error`), and removes it after 3 seconds.
- Two demo buttons: one ok toast, one error toast.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — clicking a button shows a toast that vanishes after 3 seconds; two clicks stack two toasts.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
