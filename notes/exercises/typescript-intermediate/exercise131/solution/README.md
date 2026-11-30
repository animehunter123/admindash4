# Exercise 131 — fetch error handling: when the API says no (solution)

**Track B · 131**

## How it works

A `fetch` Promise resolves for any HTTP status, even 500 — it rejects only when the request never reached the server (offline, wrong port, DNS). So there are two checks: `try/catch` around the fetch for the network, and `res.ok` after it for the status. Show the status number to the user — 'error 500' is actionable, 'something went wrong' is not. This is the client half of exercise 42's loading/error states.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
