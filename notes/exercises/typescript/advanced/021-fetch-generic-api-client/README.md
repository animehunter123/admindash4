
# TypeScript 021 - A Generic Typed API Client

> Track: TypeScript · Exercise 21 of 25 · Hints only - no solutions.

## Concept

Combine generics + fetch into async function api<T>(path: string): Promise<T> and typed wrappers per endpoint - the frontend mirror of admindash4's JSON API.

## Task

Implement api<T>(path: string, init?: RequestInit): Promise<T> (ok check, json cast to T with a comment about the trust boundary), then getBookmark(id): Promise<Bookmark> and getPage(): Promise<Page<Bookmark>> (re-declare Page) built on it, plus postJson<T, B>(path, body: B): Promise<T> setting content-type and stringifying.

## Starter snippet

```typescript
// Re-declare Bookmark and Page<T> here.
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  // TODO
  throw new Error("todo");
}
```

## Hints

- JSON.stringify the body and set "content-type": "application/json" - servers reject otherwise.
- The cast inside api is the single audited trust point - say so in its comment.

## Check yourself

Both wrappers are one-liners over api/postJson with precise return types.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


