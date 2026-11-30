# Exercise 80 — Redirects: send them somewhere else

**Track A · 80**

## Goal

A redirect is a status code plus a Location. After a form POST, redirecting home stops the browser re-posting on refresh.

## Your task

- GET `/old-home` redirects (303) to `/new-home`; GET `/new-home` says `"welcome home"`.
- POST `/go` redirects to `/` — the POST-redirect-GET pattern.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -i http://127.0.0.1:3031/old-home` shows `303` and `location: /new-home`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
