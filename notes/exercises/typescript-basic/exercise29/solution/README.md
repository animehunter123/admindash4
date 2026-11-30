# Exercise 29 — Variables and types (solution)

**Track B · 29**

## How it works

`let` declares a variable you can reassign; `const` declares
one you cannot. The `: type` annotation tells the compiler what
kind of value belongs there — assigning a string to a `number`
is a compile error, not a runtime surprise. Backticks make a
template literal: `${value}` drops a value into a string. That is
the whole foundation: everything else in this track is variables
with more interesting types.
To recompile after editing main.ts: npx tsc (if TypeScript is installed) — or use the project's: ../../../../../frontend/node_modules/.bin/tsc -p .

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
