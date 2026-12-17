
# TypeScript 020 - Fetch Typing: Response & JSON

> Track: TypeScript · Exercise 20 of 25 · Hints only - no solutions.

## Concept

fetch returns Promise<Response>; res.json() returns Promise<any> - the trust boundary. Type it by validating, not just asserting. Also handle !res.ok before parsing, since fetch does not reject on 404.

## Task

Write async function getTitles(): Promise<string[]> fetching "/api/titles", throwing on !res.ok, parsing json as unknown, and narrowing it to string[] with an Array.isArray + every check. Comment why as string[] alone is weaker.

## Starter snippet

```typescript
async function getTitles(): Promise<string[]> {
  const res = await fetch("/api/titles");
  // TODO: ok check, json as unknown, validate, return
  return []; // replace
}
```

## Hints

- res.ok check first - a 404 body may still be JSON (an error object).
- Validate the array and its element types; validation is the runtime half of typing.

## Check yourself

Function returns a genuinely checked string[]; error path throws.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


