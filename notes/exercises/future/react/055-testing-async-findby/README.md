
# 055 — findBy: Waiting for Async UI

## Concept

findBy* queries return promises that wait for async content, replacing manual sleeps in tests of fetching components.

## Task

Test a component that loads bookmarks from a stubbed async source: assert a loading indicator appears first, then await the bookmark titles with findByText, and assert the loading indicator is gone.

## Starter

```jsx
test('loads bookmarks', async () => {
  render(<BookmarkList fetchBookmarks={async () => [{ id: 1, title: 'Rust Book' }]} />);
  // TODO: expect loading; await screen.findByText('Rust Book'); expect no loading
});
```

## Hints

- findByText waits up to ~1s by default, polling for the element.
- queryByText returns null instead of throwing — right for 'is it gone?' checks.
- Inject the fetcher as a prop in tests instead of mocking global fetch when you can.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


