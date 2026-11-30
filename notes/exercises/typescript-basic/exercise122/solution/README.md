# Exercise 122 — DOM: build a table from data (solution)

**Track B · 122**

## How it works

`createElement("tr")` makes an element that exists only in memory until `appendChild` attaches it — building the whole table first and attaching it once is faster than attaching row by row. `textContent` (not `innerHTML`) sets the cell text safely: a name containing `<` stays text. The average is computed from the data before rendering, the same split as the Maud table in exercise 91.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
