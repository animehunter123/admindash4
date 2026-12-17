
# 056 — Mocking fetch Without Tears

## Concept

vi.stubGlobal/mock replaces fetch in tests so components run against scripted responses, including failures.

## Task

Test both paths of a fetching component against a mocked fetch: a 200 JSON response renders the data, and a rejected fetch renders the error message with its Retry button.

## Starter

```jsx
test('shows error on failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom')));
  render(<BookmarkList />);
  // TODO: await findByText(/could not/i)
});
```

## Hints

- A successful mock resolves { ok: true, json: async () => data }.
- Restore globals after tests (vi.unstubAllGlobals in afterEach).
- Two tests, two scripted fetches — never let tests hit a real network.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


